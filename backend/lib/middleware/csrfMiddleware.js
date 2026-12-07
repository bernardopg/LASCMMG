/**
 * Proteção CSRF por double-submit assinado.
 *
 * O servidor emite um token `<aleatório>.<timestamp>.<hmac>` no cookie
 * `csrfToken` e no corpo de `/api/csrf-token`. Requisições que alteram estado
 * precisam devolver o mesmo token no header `X-CSRF-Token`. Um site de terceiros
 * não consegue ler o cookie nem definir o header, então não consegue forjar a
 * requisição. A assinatura impede que um token arbitrário seja plantado no
 * cookie e o timestamp limita a validade.
 */
const crypto = require('crypto');
const { CSRF_SECRET } = require('../config/config');

const CSRF_CONFIG = {
  tokenValidity: 30 * 60, // segundos
  headerName: 'X-CSRF-Token',
  cookieName: 'csrfToken',
  protectedMethods: ['POST', 'PUT', 'PATCH', 'DELETE'],
};

function sign(payload) {
  return crypto.createHmac('sha256', CSRF_SECRET).update(payload).digest('hex');
}

function safeEqual(a, b) {
  const bufferA = Buffer.from(String(a));
  const bufferB = Buffer.from(String(b));
  return bufferA.length === bufferB.length && crypto.timingSafeEqual(bufferA, bufferB);
}

function generateToken() {
  const payload = `${crypto.randomBytes(32).toString('hex')}.${Date.now()}`;
  return `${payload}.${sign(payload)}`;
}

function verifyToken(token) {
  if (typeof token !== 'string' || token.length > 256) return false;

  const parts = token.split('.');
  if (parts.length !== 3) return false;

  const [random, timestamp, signature] = parts;
  if (!safeEqual(signature, sign(`${random}.${timestamp}`))) return false;

  const issuedAt = Number(timestamp);
  if (!Number.isFinite(issuedAt)) return false;

  const age = Date.now() - issuedAt;
  return age >= 0 && age <= CSRF_CONFIG.tokenValidity * 1000;
}

function csrfProvider(req, res, next) {
  const token = generateToken();

  res.set(CSRF_CONFIG.headerName, token);
  res.cookie(CSRF_CONFIG.cookieName, token, {
    httpOnly: false, // o cliente precisa ler o token para devolvê-lo no header
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: CSRF_CONFIG.tokenValidity * 1000,
  });
  res.locals.csrfToken = token;
  next();
}

function csrfProtection(req, res, next) {
  if (!CSRF_CONFIG.protectedMethods.includes(req.method)) {
    return next();
  }

  // Nomes literais (iguais a CSRF_CONFIG) para que a análise estática
  // reconheça este middleware como a verificação de CSRF. req.cookies é
  // sempre definido pelo cookie-parser, registrado antes deste middleware.
  const headerToken = req.headers['x-csrf-token'];
  const cookieToken = req.cookies.csrfToken;

  // O token precisa vir no header: aceitar só o cookie anularia a proteção,
  // já que o navegador o envia automaticamente em requisições forjadas.
  const isValid =
    typeof headerToken === 'string' &&
    typeof cookieToken === 'string' &&
    safeEqual(headerToken, cookieToken) &&
    verifyToken(cookieToken);

  if (!isValid) {
    return res.status(403).json({
      success: false,
      message: 'Token CSRF inválido ou expirado. Recarregue a página e tente novamente.',
    });
  }
  next();
}

module.exports = {
  csrfProvider,
  csrfProtection,
  generateToken,
  verifyToken,
  CSRF_CONFIG,
};
