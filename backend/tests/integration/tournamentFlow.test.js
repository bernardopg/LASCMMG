import { beforeAll, describe, expect, it } from 'vitest';
import database from '../../lib/db/database';
import { createClient, loginAsAdmin, loginAsUser, prepareDatabase } from '../helpers/testApp';

describe('Fluxo de torneio', () => {
  let client;
  let adminToken;
  let userToken;
  let tournamentId;
  let state;

  beforeAll(async () => {
    await prepareDatabase();
    client = await createClient();
    adminToken = await loginAsAdmin(client);
    userToken = await loginAsUser(client);
  });

  it('cria o torneio e inscreve jogadores', async () => {
    const created = await client
      .post('/api/tournaments/create', adminToken)
      .send({ name: 'Copa Fluxo', date: '2030-03-01', numPlayersExpected: 4 });
    expect(created.status).toBe(201);
    tournamentId = created.body.tournamentId;

    for (const PlayerName of ['Ana', 'Bia', 'Caio', 'Davi']) {
      const added = await client
        .post(`/api/tournaments/${tournamentId}/players`, adminToken)
        .send({ PlayerName });
      expect(added.status).toBe(201);
    }

    const players = await client.get(`/api/tournaments/${tournamentId}/players`);
    expect(players.body.players).toHaveLength(4);
  });

  it('gera o chaveamento e devolve o estado salvo', async () => {
    const generated = await client
      .post(`/api/tournaments/${tournamentId}/generate-bracket`, adminToken)
      .send({});
    expect(generated.status).toBe(200);

    const response = await client.get(`/api/tournaments/${tournamentId}/state`);
    expect(response.status).toBe(200);
    state = response.body;
    expect(Object.keys(state.matches)).toEqual(['1', '2', '3']);
    expect(state.matches['1'].players).toHaveLength(2);
  });

  it('grava as partidas do chaveamento no banco', () => {
    const rows = database.db
      .prepare('SELECT match_number FROM matches WHERE tournament_id = ? ORDER BY match_number')
      .all(tournamentId);
    expect(rows.map((row) => row.match_number)).toEqual([1, 2, 3]);
  });

  it('lista partidas não agendadas para o admin', async () => {
    const denied = await client.get('/api/admin/matches/unscheduled', userToken);
    expect(denied.status).toBe(403);

    const response = await client.get(
      `/api/admin/matches/unscheduled?tournamentId=${tournamentId}`,
      adminToken
    );
    expect(response.status).toBe(200);
    expect(response.body.matches).toHaveLength(3);
    expect(response.body.matches[0]).toMatchObject({
      tournament_name: 'Copa Fluxo',
      match_number: 1,
    });
    expect(response.body.matches[0].player1_name).toEqual(expect.any(String));
  });

  it('registra placar como admin, recusa usuário comum e atualiza o chaveamento', async () => {
    const match = database.db
      .prepare('SELECT id, player1_id FROM matches WHERE tournament_id = ? AND match_number = 2')
      .get(tournamentId);

    const payload = {
      tournamentId,
      matchId: match.id,
      player1Score: 3,
      player2Score: 0,
      winnerId: match.player1_id,
      stateMatchKey: '2',
    };

    const denied = await client.post('/api/scores', userToken).send(payload);
    expect(denied.status).toBe(403);

    const saved = await client.post('/api/scores', adminToken).send(payload);
    expect(saved.status).toBe(201);

    const pending = await client.get(
      `/api/admin/matches/unscheduled?tournamentId=${tournamentId}`,
      adminToken
    );
    expect(pending.body.matches.map((m) => m.match_number)).toEqual([1, 3]);

    const updated = (await client.get(`/api/tournaments/${tournamentId}/state`)).body;
    expect(updated.matches['2'].score).toEqual([3, 0]);
    expect(updated.matches['2'].winner).toBe(0);

    const scores = await client.get(`/api/tournaments/${tournamentId}/scores`);
    expect(scores.body.totalScores).toBe(1);
  });

  it('atualiza vencedor e agenda de uma partida', async () => {
    const winner = await client
      .patch(`/api/tournaments/${tournamentId}/matches/1/winner`, adminToken)
      .send({ winnerId: state.matches['1'].players[0].db_id, player1Score: 2, player2Score: 1 });
    expect(winner.status).toBe(200);
    expect(winner.body.newState.matches['1'].winner).toBe(0);

    // Os dois vencedores das semifinais chegam à final.
    const semi1Winner = state.matches['1'].players[0];
    const semi2Winner = state.matches['2'].players[0];
    const finalists = winner.body.newState.matches['3'].players.map((p) => p.db_id).sort();
    expect(finalists).toEqual([semi1Winner.db_id, semi2Winner.db_id].sort());

    // Corrigir o resultado troca o finalista, sem deixar o vencedor antigo na final.
    const corrected = await client
      .patch(`/api/tournaments/${tournamentId}/matches/1/winner`, adminToken)
      .send({ winnerId: state.matches['1'].players[1].db_id, player1Score: 1, player2Score: 2 });
    const correctedFinalists = corrected.body.newState.matches['3'].players.map((p) => p.db_id);
    expect(correctedFinalists).toContain(state.matches['1'].players[1].db_id);
    expect(correctedFinalists).not.toContain(semi1Winner.db_id);

    // O placar entra no histórico uma única vez por partida e a final ganha os jogadores no banco.
    const scores = await client.get(`/api/tournaments/${tournamentId}/scores`);
    expect(scores.body.totalScores).toBe(2);
    const finalRow = database.db
      .prepare(
        'SELECT player1_id, player2_id FROM matches WHERE tournament_id = ? AND match_number = 3'
      )
      .get(tournamentId);
    expect([finalRow.player1_id, finalRow.player2_id].sort()).toEqual(
      [...correctedFinalists].sort()
    );

    const missing = await client
      .patch(`/api/tournaments/${tournamentId}/matches/999/winner`, adminToken)
      .send({ winnerId: null, player1Score: 0, player2Score: 0 });
    expect(missing.status).toBe(404);
  });

  it('atualiza partidas, vitórias e derrotas dos jogadores a partir dos placares', () => {
    const stats = (dbId) =>
      database.db.prepare('SELECT games_played, wins, losses FROM players WHERE id = ?').get(dbId);

    // Partida 1 corrigida: o segundo jogador venceu. Partida 2: o primeiro venceu.
    const [m1Loser, m1Winner] = state.matches['1'].players;
    const [m2Winner, m2Loser] = state.matches['2'].players;

    expect(stats(m1Winner.db_id)).toEqual({ games_played: 1, wins: 1, losses: 0 });
    expect(stats(m1Loser.db_id)).toEqual({ games_played: 1, wins: 0, losses: 1 });
    expect(stats(m2Winner.db_id)).toEqual({ games_played: 1, wins: 1, losses: 0 });
    expect(stats(m2Loser.db_id)).toEqual({ games_played: 1, wins: 0, losses: 1 });
  });

  it('edita propriedades individuais do torneio', async () => {
    const description = await client
      .patch(`/api/tournaments/${tournamentId}/description`, adminToken)
      .send({ description: 'Nova descrição' });
    expect(description.status).toBe(200);
    expect(description.body.tournament.description).toBe('Nova descrição');

    const date = await client
      .patch(`/api/tournaments/${tournamentId}/date`, adminToken)
      .send({ date: '2030-04-02' });
    expect(date.status).toBe(200);
    expect(date.body.tournament.date).toContain('2030-04-02');

    const expected = await client
      .patch(`/api/tournaments/${tournamentId}/num_players_expected`, adminToken)
      .send({ num_players_expected: 8 });
    expect(expected.body.tournament.num_players_expected).toBe(8);

    // O formato não muda depois que o chaveamento foi gerado.
    const format = await client
      .patch(`/api/tournaments/${tournamentId}/bracket_type`, adminToken)
      .send({ bracket_type: 'double-elimination' });
    expect(format.status).toBe(409);

    const invalid = await client
      .patch(`/api/tournaments/${tournamentId}/status`, adminToken)
      .send({ status: 'Inexistente' });
    expect(invalid.status).toBe(400);
  });

  it('expõe estatísticas do torneio e do painel admin', async () => {
    const stats = await client.get(`/api/tournaments/${tournamentId}/stats`, userToken);
    expect(stats.status).toBe(200);
    expect(stats.body.stats.tournamentInfo.totalMatches).toBe(3);
    expect(stats.body.stats.topPlayers[0]).toMatchObject({
      wins: 1,
      totalMatches: 1,
      winRate: 100,
    });

    const admin = await client.get('/api/admin/stats', adminToken);
    expect(admin.status).toBe(200);
    expect(admin.body.stats.players.total).toBeGreaterThanOrEqual(4);

    const users = await client.get('/api/admin/users', adminToken);
    expect(users.status).toBe(200);
    expect(users.body.users.length).toBeGreaterThanOrEqual(1);
  });

  it('cria, restaura e remove backup mantendo os dados', async () => {
    const created = await client.post('/api/admin/backup/create', adminToken).send({});
    expect(created.status).toBe(201);
    const fileName = created.body.backup.fileName;

    await client
      .patch(`/api/tournaments/${tournamentId}/description`, adminToken)
      .send({ description: 'Alterada depois do backup' });

    const restored = await client
      .post('/api/admin/backup/restore', adminToken)
      .send({ backupFileName: fileName, force: true });
    expect(restored.status).toBe(200);

    const tournament = await client.get(`/api/tournaments/${tournamentId}`);
    expect(tournament.body.tournament.description).toBe('Nova descrição');

    const removed = await client.delete(`/api/admin/backup/${fileName}`, adminToken);
    expect(removed.status).toBe(200);
  });

  it('lista na lixeira só os itens excluídos, com paginação coerente', async () => {
    const empty = await client.get('/api/admin/trash?page=1&limit=10', adminToken);
    expect(empty.status).toBe(200);
    expect(empty.body).toMatchObject({ items: [], totalItems: 0, totalPages: 1 });

    const playerId = state.matches['1'].players[0].db_id;
    const removed = await client.delete(`/api/admin/players/${playerId}`, adminToken);
    expect(removed.status).toBe(200);

    const trash = await client.get('/api/admin/trash?page=1&limit=10', adminToken);
    expect(trash.body.totalItems).toBe(1);
    expect(trash.body.totalPages).toBe(1);
    expect(trash.body.items).toEqual([expect.objectContaining({ id: playerId, type: 'player' })]);
  });
});
