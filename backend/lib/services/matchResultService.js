/**
 * Aplica o resultado de uma partida ao estado do chaveamento e mantém a
 * tabela `matches` alinhada com ele.
 */
const bracketUtils = require('../utils/bracketUtils');
const { runAsync } = require('../db/database');

/**
 * Normaliza a chave de uma partida. Recusa nomes que alcançam o protótipo do
 * objeto, já que a chave pode vir da URL.
 */
function safeMatchKey(matchKey) {
  const key = String(matchKey);
  if (key === '__proto__' || key === 'constructor' || key === 'prototype') return null;
  return key;
}

function getOwnMatch(state, matchKey) {
  if (!state || !state.matches || typeof state.matches !== 'object') return null;
  const key = safeMatchKey(matchKey);
  if (key === null || !Object.hasOwn(state.matches, key)) return null;
  const match = state.matches[key];
  return match && typeof match === 'object' ? match : null;
}

/**
 * Registra placar e vencedor de uma partida no estado e avança os jogadores
 * (o perdedor também, na chave superior da dupla eliminação).
 *
 * @param {object} state Estado do chaveamento (alterado no lugar).
 * @param {string|number} matchKey Chave da partida em state.matches.
 * @param {{ player1Score: number|null, player2Score: number|null, winnerIndex?: 0|1|null }} result
 * @returns {{ match: object, winnerIndex: 0|1, champion: object|null }|null}
 *   null se a partida não existe.
 * @throws {bracketUtils.BracketError} resultado que o chaveamento não aceita.
 */
function applyMatchResult(state, matchKey, result) {
  const key = safeMatchKey(matchKey);
  if (key === null || !getOwnMatch(state, key)) return null;
  return bracketUtils.recordMatchResult(state, key, result);
}

/**
 * Status do torneio depois de um resultado: concluído quando há campeão,
 * de volta a "Em Andamento" se uma correção desfez o campeão.
 */
function statusAfterResult(currentStatus, champion) {
  if (champion) return 'Concluído';
  if (currentStatus === 'Concluído') return 'Em Andamento';
  return currentStatus;
}

/** Status HTTP para cada recusa do chaveamento. */
const BRACKET_ERROR_STATUS = { NOT_FOUND: 404, NOT_READY: 409, DRAW: 400, DOWNSTREAM_PLAYED: 409 };

/**
 * Copia para a tabela `matches` os jogadores de cada partida do estado, para
 * que as fases seguintes apareçam com os nomes certos fora do chaveamento.
 */
async function syncMatchPlayers(tournamentId, state) {
  if (!state || !state.matches || typeof state.matches !== 'object') return;

  for (const [matchKey, match] of Object.entries(state.matches)) {
    const matchNumber = parseInt(matchKey, 10);
    if (!Number.isInteger(matchNumber) || !match || !Array.isArray(match.players)) continue;

    await runAsync(
      `UPDATE matches
       SET player1_id = ?, player2_id = ?, updated_at = CURRENT_TIMESTAMP
       WHERE tournament_id = ? AND match_number = ?`,
      [match.players[0]?.db_id ?? null, match.players[1]?.db_id ?? null, tournamentId, matchNumber]
    );
  }
}

module.exports = {
  applyMatchResult,
  syncMatchPlayers,
  getOwnMatch,
  statusAfterResult,
  BRACKET_ERROR_STATUS,
  BracketError: bracketUtils.BracketError,
};
