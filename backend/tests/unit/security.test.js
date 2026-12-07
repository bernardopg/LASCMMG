import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveInside } from '../../lib/utils/pathUtils';
import { generateToken, verifyToken } from '../../lib/middleware/csrfMiddleware';
import { MemoryStore } from '../../lib/db/redisClient';
import { stripControlChars } from '../../lib/logger/logger';

describe('resolveInside', () => {
  const base = path.resolve('/srv/app/backups');

  it('resolve nomes dentro do diretório', () => {
    expect(resolveInside(base, 'a.db')).toBe(path.join(base, 'a.db'));
  });

  it.each(['../a.db', '../../etc/passwd', '/etc/passwd', '.', '', 'a\0b', null, 42])(
    'rejeita %j',
    (name) => {
      expect(() => resolveInside(base, name)).toThrow();
    }
  );

  it('não confunde diretório irmão com prefixo igual', () => {
    expect(() => resolveInside(base, '../backups-outro/a.db')).toThrow();
  });
});

describe('token CSRF', () => {
  it('valida token recém-gerado', () => {
    expect(verifyToken(generateToken())).toBe(true);
  });

  it('rejeita valores malformados ou adulterados', () => {
    const token = generateToken();
    const [random, timestamp, signature] = token.split('.');
    expect(verifyToken(`${random}.${Number(timestamp) + 1}.${signature}`)).toBe(false);
    expect(verifyToken(`${random}.${timestamp}`)).toBe(false);
    expect(verifyToken('')).toBe(false);
    expect(verifyToken(undefined)).toBe(false);
    expect(verifyToken('a'.repeat(1000))).toBe(false);
  });
});

describe('MemoryStore (fallback do Redis)', () => {
  it('guarda, expira e remove chaves', async () => {
    const store = new MemoryStore();
    await store.set('k', 'v', { EX: 60 });
    expect(await store.get('k')).toBe('v');
    expect(await store.exists('k')).toBe(1);
    expect(await store.ttl('k')).toBeGreaterThan(0);

    await store.set('curta', 'v', { PX: 1 });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await store.get('curta')).toBeNull();

    expect(await store.del(['k', 'inexistente'])).toBe(1);
    expect(await store.get('k')).toBeNull();
  });

  it('conta com incr e respeita expire', async () => {
    const store = new MemoryStore();
    expect(await store.incr('n')).toBe(1);
    expect(await store.incr('n')).toBe(2);
    expect(await store.expire('n', 60)).toBe(true);
    expect(await store.expire('ausente', 60)).toBe(false);
  });

  it('implementa conjuntos, keys e multi', async () => {
    const store = new MemoryStore();
    await store.sAdd('s', 'a');
    await store.sAdd('s', ['b', 'a']);
    expect((await store.sMembers('s')).sort()).toEqual(['a', 'b']);
    expect(await store.sIsMember('s', 'a')).toBe(true);
    await store.sRem('s', 'a');
    expect(await store.sIsMember('s', 'a')).toBe(false);

    await store.set('refresh:1', 'x');
    await store.set('refresh:2', 'y');
    expect((await store.keys('refresh:*')).sort()).toEqual(['refresh:1', 'refresh:2']);

    await store.multi().del('refresh:1').del('refresh:2').exec();
    expect(await store.keys('refresh:*')).toEqual([]);
  });
});

describe('sanitização de logs', () => {
  it('remove quebras de linha e caracteres de controle das mensagens', () => {
    const forged = 'nome\r\n{"level":50,"msg":"linha forjada"}\u2028fim\ttab';
    const clean = stripControlChars(forged);
    // eslint-disable-next-line no-control-regex
    expect(clean).not.toMatch(/[\u0000-\u001f\u007f\u2028\u2029]/);
    expect(clean).toBe('nome {"level":50,"msg":"linha forjada"} fim tab');
  });

  it('não altera valores que não são texto', () => {
    const fields = { a: 1 };
    expect(stripControlChars(fields)).toBe(fields);
    expect(stripControlChars(42)).toBe(42);
  });
});
