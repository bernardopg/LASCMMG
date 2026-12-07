/**
 * Aplica o resultado de uma partida ao estado do chaveamento e mantém a
 * tabela `matches` alinhada com ele.
 */
const bracketUtils = require('../utils/bracketUtils');
const { runAsync } = require('../db/database');

const PLACEHOLDER = { name: 'A definir', score: null, nickname: '', db_id: null };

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
 * Tira de uma partida seguinte os jogadores vindos de `match`. Necessário
 * quando um resultado é corrigido: sem isso o vencedor antigo continuaria
 * na próxima fase.
 */
function clearAdvancedPlayers(state, match, targetKey) {
  const target = getOwnMatch(state, targetKey);
  if (!target || !Array.isArray(target.players)) return;

  const sourceIds = (match.players || []).map((p) => p && p.db_id).filter((id) => id != null);
  target.players = target.players.map((player) =>
    player && sourceIds.includes(player.db_id) ? { ...PLACEHOLDER } : player
  );
}

/**
 * Registra placar e vencedor de uma partida no estado e avança o vencedor
 * (e o perdedor, em dupla eliminação) para a próxima partida.
 *
 * @param {object} state Estado do chaveamento (alterado no lugar).
 * @param {string|number} matchKey Chave da partida em state.matches.
 * @param {{ player1Score: number|null, player2Score: number|null, winnerIndex?: 0|1|null }} result
 * @returns {{ match: object, winnerIndex: 0|1|null }|null} null se a partida não existe.
 */
function applyMatchResult(state, matchKey, { player1Score, player2Score, winnerIndex = null }) {
  const key = safeMatchKey(matchKey);
  if (key === null) return null;
  const match = getOwnMatch(state, key);
  if (!match) return null;

  const scores = [player1Score ?? null, player2Score ?? null];
  match.score = scores;
  if (Array.isArray(match.players)) {
    match.players.forEach((player, index) => {
      if (player) player.score = scores[index];
    });
  }

  let resolvedWinner = winnerIndex === 0 || winnerIndex === 1 ? winnerIndex : null;
  if (resolvedWinner === null && scores[0] !== null && scores[1] !== null) {
    if (scores[0] > scores[1]) resolvedWinner = 0;
    else if (scores[1] > scores[0]) resolvedWinner = 1;
  }
  match.winner = resolvedWinner;

  clearAdvancedPlayers(state, match, match.nextMatch);
  clearAdvancedPlayers(state, match, match.nextLoserMatch);

  if (resolvedWinner !== null && Array.isArray(match.players) && match.players.length === 2) {
    bracketUtils.advancePlayersInBracket(state, key, resolvedWinner);
  }

  return { match, winnerIndex: resolvedWinner };
}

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

module.exports = { applyMatchResult, syncMatchPlayers, getOwnMatch };
