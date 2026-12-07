const path = require('path');

/**
 * Resolve `name` dentro de `baseDir` e garante que o resultado não escapa do
 * diretório (ex.: `../../etc/passwd` ou caminhos absolutos).
 *
 * @param {string} baseDir Diretório permitido.
 * @param {string} name Nome de arquivo ou caminho relativo vindo de fora.
 * @returns {string} Caminho absoluto dentro de `baseDir`.
 * @throws {Error} Com `code = 'EPATHOUTSIDE'` quando o caminho sai do diretório.
 */
function resolveInside(baseDir, name) {
  if (typeof name !== 'string' || name.length === 0 || name.includes('\0')) {
    const error = new Error('Nome de arquivo inválido.');
    error.code = 'EPATHOUTSIDE';
    throw error;
  }

  const base = path.resolve(baseDir);
  const resolved = path.resolve(base, name);

  if (!resolved.startsWith(base + path.sep)) {
    const error = new Error('Caminho fora do diretório permitido.');
    error.code = 'EPATHOUTSIDE';
    throw error;
  }

  return resolved;
}

module.exports = { resolveInside };
