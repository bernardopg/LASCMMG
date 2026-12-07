/**
 * Cliente Redis com fallback em memória.
 *
 * O Redis guarda estado de segurança (blacklist de JWT, refresh tokens,
 * tentativas de login, sessões ativas). Quando ele não está disponível, a
 * aplicação continua funcionando com um armazenamento em memória que expõe o
 * mesmo subconjunto de comandos. Esse armazenamento é local ao processo e é
 * perdido a cada reinicialização, então produção deve sempre ter um Redis real.
 */
const redis = require('redis');
const { logger } = require('../logger/logger');
const { REDIS_URL, NODE_ENV } = require('../config/config');

const CONNECT_TIMEOUT_MS = 5000;
const MAX_RECONNECT_DELAY_MS = 30000;

/**
 * Subconjunto em memória da API do node-redis usada pelo backend.
 */
class MemoryStore {
  constructor() {
    this.isMemoryFallback = true;
    this.isOpen = true;
    this.isReady = true;
    this.data = new Map(); // key -> { value, expiresAt }
    this.sweeper = setInterval(() => this.sweep(), 60 * 1000);
    this.sweeper.unref();
  }

  sweep() {
    const now = Date.now();
    for (const [key, entry] of this.data) {
      if (entry.expiresAt !== null && entry.expiresAt <= now) this.data.delete(key);
    }
  }

  entry(key) {
    const entry = this.data.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.data.delete(key);
      return undefined;
    }
    return entry;
  }

  async get(key) {
    const entry = this.entry(key);
    return entry && typeof entry.value === 'string' ? entry.value : null;
  }

  async set(key, value, options = {}) {
    let expiresAt = null;
    if (options.EX) expiresAt = Date.now() + options.EX * 1000;
    else if (options.PX) expiresAt = Date.now() + options.PX;
    if (options.NX && this.entry(key)) return null;
    this.data.set(key, { value: String(value), expiresAt });
    return 'OK';
  }

  async setEx(key, seconds, value) {
    return this.set(key, value, { EX: seconds });
  }

  async pSetEx(key, milliseconds, value) {
    return this.set(key, value, { PX: milliseconds });
  }

  async del(keys) {
    let removed = 0;
    for (const key of Array.isArray(keys) ? keys : [keys]) {
      if (this.entry(key)) removed++;
      this.data.delete(key);
    }
    return removed;
  }

  async exists(key) {
    return this.entry(key) ? 1 : 0;
  }

  async incr(key) {
    const entry = this.entry(key);
    const next = (entry ? parseInt(entry.value, 10) || 0 : 0) + 1;
    this.data.set(key, { value: String(next), expiresAt: entry ? entry.expiresAt : null });
    return next;
  }

  async expire(key, seconds) {
    const entry = this.entry(key);
    if (!entry) return false;
    entry.expiresAt = Date.now() + seconds * 1000;
    return true;
  }

  async ttl(key) {
    const entry = this.entry(key);
    if (!entry) return -2;
    if (entry.expiresAt === null) return -1;
    return Math.ceil((entry.expiresAt - Date.now()) / 1000);
  }

  async keys(pattern = '*') {
    const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    const matcher = new RegExp(`^${escaped.replace(/\?/g, '.')}$`);
    return [...this.data.keys()].filter((key) => this.entry(key) && matcher.test(key));
  }

  setOf(key, create) {
    const entry = this.entry(key);
    if (entry && entry.value instanceof Set) return entry.value;
    if (!create) return null;
    const members = new Set();
    this.data.set(key, { value: members, expiresAt: null });
    return members;
  }

  async sAdd(key, members) {
    const set = this.setOf(key, true);
    let added = 0;
    for (const member of Array.isArray(members) ? members : [members]) {
      if (!set.has(member)) added++;
      set.add(member);
    }
    return added;
  }

  async sRem(key, members) {
    const set = this.setOf(key, false);
    if (!set) return 0;
    let removed = 0;
    for (const member of Array.isArray(members) ? members : [members]) {
      if (set.delete(member)) removed++;
    }
    if (set.size === 0) this.data.delete(key);
    return removed;
  }

  async sMembers(key) {
    const set = this.setOf(key, false);
    return set ? [...set] : [];
  }

  async sIsMember(key, member) {
    const set = this.setOf(key, false);
    return set ? set.has(member) : false;
  }

  async ping() {
    return 'PONG';
  }

  async flushDb() {
    this.data.clear();
    return 'OK';
  }

  multi() {
    const queued = [];
    const chain = new Proxy(
      {},
      {
        get: (_target, command) => {
          if (command === 'exec') {
            return async () => {
              const results = [];
              for (const [name, args] of queued) results.push(await this[name](...args));
              return results;
            };
          }
          return (...args) => {
            queued.push([command, args]);
            return chain;
          };
        },
      }
    );
    return chain;
  }

  async quit() {
    return 'OK';
  }
}

let realClient = null;
let connecting = null;
let memoryStore = null;
let fallbackWarned = false;

function getMemoryStore() {
  if (!memoryStore) memoryStore = new MemoryStore();
  if (!fallbackWarned) {
    fallbackWarned = true;
    const message =
      'Redis indisponível: usando armazenamento em memória. Blacklist de tokens, refresh tokens e bloqueios não sobrevivem a reinicializações.';
    if (NODE_ENV === 'production') {
      logger.error({ component: 'RedisClient' }, message);
    } else {
      logger.warn({ component: 'RedisClient' }, message);
    }
  }
  return memoryStore;
}

function redisDisabled() {
  return NODE_ENV === 'test' || process.env.REDIS_DISABLED === 'true';
}

/**
 * Inicia a conexão com o Redis. Nunca rejeita: em caso de falha, o cliente
 * continua tentando reconectar em segundo plano e o fallback em memória é
 * usado enquanto isso.
 */
async function connectToRedis() {
  if (redisDisabled()) return getMemoryStore();
  if (realClient && realClient.isReady) return realClient;
  if (connecting) return connecting;

  const client = redis.createClient({
    url: REDIS_URL,
    socket: {
      connectTimeout: CONNECT_TIMEOUT_MS,
      reconnectStrategy: (retries) => Math.min(retries * 500, MAX_RECONNECT_DELAY_MS),
    },
  });

  let lastError = null;
  client.on('ready', () => {
    lastError = null;
    fallbackWarned = false;
    logger.info({ component: 'RedisClient' }, 'Conectado ao Redis.');
  });
  client.on('error', (err) => {
    // O cliente emite um erro a cada tentativa de reconexão; registra só quando muda.
    if (lastError !== err.message) {
      lastError = err.message;
      logger.error({ component: 'RedisClient', error: err.message }, 'Erro no cliente Redis.');
    }
  });

  realClient = client;
  connecting = Promise.race([
    client.connect().then(() => client),
    new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), CONNECT_TIMEOUT_MS);
      timer.unref();
    }),
  ])
    .catch(() => null)
    .then((connected) => {
      connecting = null;
      return connected || getMemoryStore();
    });

  return connecting;
}

/**
 * Retorna o cliente Redis quando pronto, ou o fallback em memória.
 * Não bloqueia a requisição esperando por reconexões.
 */
async function getClient() {
  if (redisDisabled()) return getMemoryStore();
  if (realClient && realClient.isReady) return realClient;
  if (!realClient) return connectToRedis();
  return getMemoryStore();
}

/**
 * Indica se o Redis real está conectado (false quando em fallback).
 */
function isRedisConnected() {
  return Boolean(realClient && realClient.isReady);
}

async function quitRedis() {
  const client = realClient;
  realClient = null;
  connecting = null;
  if (client && client.isOpen) {
    try {
      await client.quit();
    } catch {
      // Conexão já encerrada.
    }
  }
}

module.exports = {
  getClient,
  connectToRedis,
  isRedisConnected,
  quitRedis,
  MemoryStore,
};
