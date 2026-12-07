import request from 'supertest';
import { app } from '../../server';
import { applyDatabaseMigrations } from '../../lib/db/db-init';
import adminModel from '../../lib/models/adminModel';

export const ADMIN = { username: 'admin@example.com', password: 'Admin#12345' };
export const USER = { username: 'user@example.com', password: 'User#12345' };

let prepared = null;

/**
 * Cria o esquema e a conta de administrador uma única vez por processo de teste.
 */
export function prepareDatabase() {
  if (!prepared) {
    prepared = (async () => {
      await applyDatabaseMigrations();
      if (!(await adminModel.getAdminByUsername(ADMIN.username))) {
        await adminModel.createAdmin({ ...ADMIN, role: 'admin' });
      }
    })();
  }
  return prepared;
}

/**
 * Cliente HTTP com cookies persistentes e token CSRF já obtido,
 * como um navegador usando a SPA.
 */
export async function createClient() {
  const agent = request.agent(app);
  const response = await agent.get('/api/csrf-token');
  const csrfToken = response.body.csrfToken;

  const send = (method, url, token) => {
    const req = agent[method](url).set('X-CSRF-Token', csrfToken);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  return {
    agent,
    csrfToken,
    get: (url, token) =>
      token ? agent.get(url).set('Authorization', `Bearer ${token}`) : agent.get(url),
    post: (url, token) => send('post', url, token),
    patch: (url, token) => send('patch', url, token),
    put: (url, token) => send('put', url, token),
    delete: (url, token) => send('delete', url, token),
  };
}

export async function loginAsAdmin(client) {
  const response = await client.post('/api/auth/login').send(ADMIN);
  return response.body.token;
}

export async function loginAsUser(client) {
  await client.post('/api/users/register').send(USER);
  const response = await client.post('/api/users/login').send(USER);
  return response.body.token;
}
