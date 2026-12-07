import os from 'node:os';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Os testes do backend usam um diretório de dados descartável, para nunca
// tocar no banco de desenvolvimento em ./data.
const testDataDir = path.join(os.tmpdir(), `lascmmg-test-${process.pid}`);

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['backend/tests/**/*.test.js'],
    // Os testes de integração compartilham o mesmo banco SQLite.
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      // A suíte faz centenas de requisições do mesmo IP.
      RATE_LIMIT_MAX_REQUESTS: '100000',
      DATA_DIR: path.join(testDataDir, 'data'),
      AUDIT_DIR: path.join(testDataDir, 'audit'),
      BACKUP_DIR: path.join(testDataDir, 'backups'),
      JWT_SECRET: 'test-jwt-secret-not-used-outside-tests',
      COOKIE_SECRET: 'test-cookie-secret-not-used-outside-tests',
      CSRF_SECRET: 'test-csrf-secret-not-used-outside-tests',
    },
  },
});
