import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../../server';
import { createClient, loginAsAdmin, loginAsUser, prepareDatabase } from '../helpers/testApp';

describe('Segurança da API', () => {
  let client;
  let adminToken;
  let userToken;

  beforeAll(async () => {
    await prepareDatabase();
    client = await createClient();
    adminToken = await loginAsAdmin(client);
    userToken = await loginAsUser(client);
  });

  describe('disponibilidade', () => {
    it('responde ao ping', async () => {
      const response = await request(app).get('/ping');
      expect(response.status).toBe(200);
      expect(response.body.message).toBe('pong');
    });

    it('envia Content-Security-Policy e identifica a requisição', async () => {
      const response = await request(app).get('/ping');
      expect(response.headers['content-security-policy']).toContain("default-src 'self'");
      expect(response.headers['x-request-id']).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    });

    it('descarta X-Request-Id malformado enviado pelo cliente', async () => {
      const response = await request(app).get('/ping').set('X-Request-Id', 'a b<script>');
      expect(response.headers['x-request-id']).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    });

    it('devolve 404 em JSON para rotas de API inexistentes', async () => {
      const response = await request(app).get('/api/nao-existe');
      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('CSRF', () => {
    it('rejeita escrita sem token', async () => {
      const response = await request(app).post('/api/users/register').send({});
      expect(response.status).toBe(403);
    });

    it('rejeita quando só o cookie é enviado, sem o header', async () => {
      const response = await client.agent.post('/api/users/register').send({});
      expect(response.status).toBe(403);
    });

    it('rejeita header diferente do cookie', async () => {
      const other = await createClient();
      const response = await client.agent
        .post('/api/users/register')
        .set('X-CSRF-Token', other.csrfToken)
        .send({});
      expect(response.status).toBe(403);
    });

    it('rejeita token com assinatura adulterada', async () => {
      const forged = client.csrfToken.replace(/.$/, (c) => (c === '0' ? '1' : '0'));
      const response = await request(app)
        .post('/api/users/register')
        .set('Cookie', `csrfToken=${forged}`)
        .set('X-CSRF-Token', forged)
        .send({});
      expect(response.status).toBe(403);
    });

    it('aceita header igual ao cookie emitido pelo servidor', async () => {
      const response = await client.post('/api/users/register').send({});
      expect(response.status).toBe(400); // passou pelo CSRF e parou na validação
    });
  });

  describe('autenticação', () => {
    it('autentica administrador e usuário', () => {
      expect(adminToken).toEqual(expect.any(String));
      expect(userToken).toEqual(expect.any(String));
    });

    it('rejeita credenciais erradas', async () => {
      const response = await client
        .post('/api/auth/login')
        .send({ username: 'admin@example.com', password: 'Errada#12345' });
      expect(response.status).toBe(401);
    });

    it('responde 401, e não erro interno, para administrador inexistente', async () => {
      const response = await client
        .post('/api/auth/login')
        .send({ username: 'ninguem@example.com', password: 'Qualquer#12345' });
      expect(response.status).toBe(401);
      expect(response.body.errorCode).toBe('INVALID_CREDENTIALS');
    });

    it('exige token nas rotas protegidas', async () => {
      const response = await client.get('/api/me');
      expect(response.status).toBe(401);
    });

    it('devolve o usuário autenticado', async () => {
      const response = await client.get('/api/me', adminToken);
      expect(response.status).toBe(200);
      expect(response.body.user.role).toBe('admin');
    });

    it('invalida o token depois do logout', async () => {
      const session = await createClient();
      const token = await loginAsAdmin(session);
      expect((await session.get('/api/me', token)).status).toBe(200);

      const logout = await session.post('/api/auth/logout', token).send({});
      expect(logout.status).toBe(200);
      expect((await session.get('/api/me', token)).status).toBe(401);
    });
  });

  describe('autorização', () => {
    const tournament = { name: 'Torneio de Teste', date: '2030-01-15' };

    it('impede usuário comum de criar torneio', async () => {
      const response = await client.post('/api/tournaments/create', userToken).send(tournament);
      expect(response.status).toBe(403);
    });

    it('impede usuário comum de acessar rotas de administração', async () => {
      expect((await client.get('/api/admin/stats', userToken)).status).toBe(403);
      expect((await client.get('/api/admin/backup/status', userToken)).status).toBe(403);
      expect((await client.get('/api/tournaments/trash', userToken)).status).toBe(403);
    });

    it('permite ao administrador criar e editar torneio', async () => {
      const created = await client.post('/api/tournaments/create', adminToken).send(tournament);
      expect(created.status).toBe(201);
      const id = created.body.tournamentId || created.body.tournament?.id;
      expect(id).toMatch(/^\d+-torneio-de-teste$/);

      const denied = await client
        .patch(`/api/tournaments/${id}/name`, userToken)
        .send({ name: 'Invadido' });
      expect(denied.status).toBe(403);

      const renamed = await client
        .patch(`/api/tournaments/${id}/name`, adminToken)
        .send({ name: 'Torneio Renomeado' });
      expect(renamed.status).toBe(200);

      const listed = await client.get('/api/tournaments');
      expect(listed.body.tournaments.map((t) => t.name)).toContain('Torneio Renomeado');
    });

    it('não altera o protótipo com chave de partida maliciosa', async () => {
      const created = await client
        .post('/api/tournaments/create', adminToken)
        .send({ name: 'Proto Teste', date: '2030-02-01' });
      const id = created.body.tournamentId || created.body.tournament?.id;

      const response = await client
        .patch(`/api/tournaments/${id}/matches/__proto__/schedule`, adminToken)
        .send({ schedule: '2030-02-01T10:00:00.000Z' });
      expect(response.status).not.toBe(200);
      expect({}.schedule).toBeUndefined();
    });
  });

  describe('entradas maliciosas', () => {
    it('rejeita nome de backup com travessia de diretório', async () => {
      const remove = await client.delete(
        '/api/admin/backup/lascmmg_backup_..%2F..%2Fpackage.json',
        adminToken
      );
      expect(remove.status).toBe(400);

      const restore = await client
        .post('/api/admin/backup/restore', adminToken)
        .send({ backupFileName: '../../data/database.sqlite', force: true });
      expect(restore.status).toBe(400);
    });

    it('não executa SQL arbitrário no analisador de planos', async () => {
      const sql = Buffer.from('DROP TABLE users').toString('base64');
      const response = await client.get(`/api/admin/performance/query-plan/${sql}`, adminToken);
      expect(response.status).toBe(404);
      expect((await client.get('/api/me', adminToken)).status).toBe(200);
    });

    it('ignora coluna de ordenação fora da lista permitida', async () => {
      const response = await client.get('/api/tournaments?orderBy=constructor&order=asc');
      expect(response.status).toBeLessThan(500);
    });
  });
});
