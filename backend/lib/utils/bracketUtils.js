/**
 * Geração e avanço de chaveamentos de eliminação simples e dupla.
 *
 * Cada partida de `state.matches` sabe para onde vão o vencedor
 * (`nextMatch` / `nextMatchSlot`) e, na chave superior da dupla eliminação,
 * o perdedor (`nextLoserMatch` / `nextLoserMatchSlot`). As vagas são fixas,
 * então corrigir um resultado devolve cada jogador ao lugar certo.
 *
 * Jogadores de uma partida:
 * - real: `{ name, nickname, score, db_id }`
 * - vaga ainda sem jogador: `{ name: 'A definir', db_id: null }`
 * - ausência definitiva (BYE): `{ name: 'BYE', db_id: null, isBye: true }`
 *
 * Uma partida contra BYE termina sozinha (W.O.) e o jogador real avança.
 */
const { logger } = require('../logger/logger');

const TBD_NAME = 'A definir';

function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function getRoundNames(state) {
  if (!state || !state.matches) return [];
  const roundNameSet = new Set();
  const matchOrder = Object.keys(state.matches).sort((a, b) => parseInt(a) - parseInt(b));
  matchOrder.forEach((matchId) => {
    if (state.matches[matchId] && state.matches[matchId].roundName) {
      roundNameSet.add(state.matches[matchId].roundName);
    }
  });
  return Array.from(roundNameSet);
}

const makeTbd = () => ({ name: TBD_NAME, score: null, nickname: '', db_id: null });
const makeBye = () => ({ name: 'BYE', score: null, nickname: '', db_id: null, isBye: true });
const fromDbPlayer = (player) => ({
  name: player.name,
  score: null,
  nickname: player.nickname || '',
  db_id: player.id,
});

const isBye = (p) => Boolean(p && !p.db_id && (p.isBye || p.name === 'BYE'));
const isReal = (p) => Boolean(p && p.db_id != null);
const isTbd = (p) => !isReal(p) && !isBye(p);
/** Cópia do jogador para a próxima partida, sem o placar da anterior. */
const carry = (p) => (isBye(p) ? makeBye() : isReal(p) ? { ...p, score: null } : makeTbd());

function ownMatch(state, key) {
  if (!state || !state.matches || key == null) return null;
  const k = String(key);
  if (k === '__proto__' || k === 'constructor' || k === 'prototype') return null;
  return Object.hasOwn(state.matches, k) ? state.matches[k] : null;
}

function roundNameFor(matchesInRound, roundIndex, prefix = '') {
  const base =
    matchesInRound === 1
      ? 'Final'
      : matchesInRound === 2
        ? 'Semifinais'
        : matchesInRound === 4
          ? 'Quartas de Final'
          : matchesInRound === 8
            ? 'Oitavas de Final'
            : `Rodada ${roundIndex + 1}`;
  return prefix ? `${prefix} ${base}` : base;
}

/**
 * Distribui os BYEs pelas partidas da primeira rodada sem pôr dois BYEs na
 * mesma partida: primeiro as partidas pares, depois as ímpares.
 */
function firstRoundPairs(players, bracketSize) {
  const matches = bracketSize / 2;
  const numByes = bracketSize - players.length;
  const order = [];
  for (let i = 0; i < matches; i += 2) order.push(i);
  for (let i = 1; i < matches; i += 2) order.push(i);
  const byeMatches = new Set(order.slice(0, numByes));

  const queue = shuffleArray([...players]);
  const pairs = [];
  for (let i = 0; i < matches; i++) {
    const p1 = fromDbPlayer(queue.shift());
    const p2 = byeMatches.has(i) ? makeBye() : fromDbPlayer(queue.shift());
    pairs.push([p1, p2]);
  }
  return pairs;
}

function bracketSizeFor(numPlayers) {
  let size = 2;
  while (size < numPlayers) size *= 2;
  return size;
}

/** Cria as rodadas da chave principal (ou superior) e liga os vencedores. */
function buildWinnersBracket(state, pairs, prefix, nextId) {
  const rounds = [];
  let count = pairs.length;
  let roundIndex = 0;
  while (count >= 1) {
    const ids = [];
    for (let i = 0; i < count; i++) {
      const id = nextId();
      ids.push(id);
      state.matches[id] = {
        players: roundIndex === 0 ? pairs[i] : [makeTbd(), makeTbd()],
        winner: null,
        roundName: roundNameFor(count, roundIndex, prefix),
        nextMatch: null,
        nextMatchSlot: null,
        bracket: 'WB',
      };
    }
    rounds.push(ids);
    count /= 2;
    roundIndex++;
  }
  for (let r = 0; r < rounds.length - 1; r++) {
    rounds[r].forEach((id, i) => {
      state.matches[id].nextMatch = rounds[r + 1][Math.floor(i / 2)];
      state.matches[id].nextMatchSlot = i % 2;
    });
  }
  return rounds;
}

function generateSingleEliminationBracket(players, baseState) {
  const bracketSize = bracketSizeFor(players.length);
  const state = { ...baseState, matches: {}, champion: null };
  let counter = 1;
  const nextId = () => counter++;
  const rounds = buildWinnersBracket(state, firstRoundPairs(players, bracketSize), '', nextId);
  state.currentRound = state.matches[rounds[0][0]].roundName;
  resolveWalkovers(state);
  return state;
}

function generateDoubleEliminationBracket(players, baseState) {
  const bracketSize = bracketSizeFor(players.length);
  const k = Math.log2(bracketSize);
  const state = { ...baseState, matches: {}, champion: null };
  let counter = 1;
  const nextId = () => counter++;

  const wb = buildWinnersBracket(state, firstRoundPairs(players, bracketSize), 'WB', nextId);

  // Chave inferior: 2(k-1) rodadas. Rodadas ímpares juntam sobreviventes da
  // própria chave; rodadas pares recebem quem perdeu na chave superior.
  const lb = [];
  const numLbRounds = 2 * (k - 1);
  for (let j = 1; j <= numLbRounds; j++) {
    const count = bracketSize / 2 ** (Math.ceil(j / 2) + 1);
    const ids = [];
    for (let i = 0; i < count; i++) {
      const id = nextId();
      ids.push(id);
      state.matches[id] = {
        players: [makeTbd(), makeTbd()],
        winner: null,
        roundName: j === numLbRounds ? 'LB Final' : `LB Rodada ${j}`,
        nextMatch: null,
        nextMatchSlot: null,
        bracket: 'LB',
      };
    }
    lb.push(ids);
  }

  const gfId = nextId();
  state.matches[gfId] = {
    players: [makeTbd(), makeTbd()],
    winner: null,
    roundName: 'Grande Final',
    nextMatch: null,
    nextMatchSlot: null,
    bracket: 'GF',
  };
  // Só é jogada se o campeão da chave inferior vencer a Grande Final.
  const resetId = nextId();
  state.matches[resetId] = {
    players: [makeTbd(), makeTbd()],
    winner: null,
    roundName: 'Grande Final (desempate)',
    nextMatch: null,
    nextMatchSlot: null,
    bracket: 'GF',
    isReset: true,
    skipped: false,
  };
  state.matches[gfId].resetMatch = resetId;

  // Perdedores da chave superior.
  wb.forEach((ids, r) => {
    ids.forEach((id, i) => {
      const match = state.matches[id];
      if (k === 1) {
        match.nextLoserMatch = gfId;
        match.nextLoserMatchSlot = 1;
      } else if (r === 0) {
        match.nextLoserMatch = lb[0][Math.floor(i / 2)];
        match.nextLoserMatchSlot = i % 2;
      } else {
        const target = lb[2 * r - 1];
        // Ordem invertida para adiar revanches da primeira rodada.
        match.nextLoserMatch = target[target.length - 1 - i];
        match.nextLoserMatchSlot = 1;
      }
    });
  });

  // Vencedores da chave inferior.
  lb.forEach((ids, idx) => {
    const j = idx + 1;
    ids.forEach((id, i) => {
      const match = state.matches[id];
      if (j === numLbRounds) {
        match.nextMatch = gfId;
        match.nextMatchSlot = 1;
      } else if (j % 2 === 1) {
        match.nextMatch = lb[idx + 1][i];
        match.nextMatchSlot = 0;
      } else {
        match.nextMatch = lb[idx + 1][Math.floor(i / 2)];
        match.nextMatchSlot = i % 2;
      }
    });
  });

  const wbFinal = state.matches[wb[wb.length - 1][0]];
  wbFinal.nextMatch = gfId;
  wbFinal.nextMatchSlot = 0;

  state.currentRound = state.matches[wb[0][0]].roundName;
  resolveWalkovers(state);
  return state;
}

/** Coloca um jogador numa vaga. Estados antigos sem vaga usam a primeira livre. */
function placeInto(state, targetKey, slot, player) {
  const target = ownMatch(state, targetKey);
  if (!target) return;
  if (slot === 0 || slot === 1) {
    target.players[slot] = player;
    return;
  }
  const free = target.players.findIndex(isTbd);
  if (free !== -1) target.players[free] = player;
  else
    logger.warn(
      { component: 'BracketUtils', targetKey, player: player.name },
      'Sem vaga livre na próxima partida.'
    );
}

/** Tira de uma vaga o jogador que veio de `sourceKey` (estados antigos: por id). */
function clearSlot(state, targetKey, slot, previous) {
  const target = ownMatch(state, targetKey);
  if (!target) return;
  if (slot === 0 || slot === 1) {
    target.players[slot] = makeTbd();
    return;
  }
  const idx = target.players.findIndex(
    (p) => isReal(previous) && isReal(p) && p.db_id === previous.db_id
  );
  if (idx !== -1) target.players[idx] = makeTbd();
}

function resetMatchOf(state, match) {
  return match && match.bracket === 'GF' && !match.isReset
    ? ownMatch(state, match.resetMatch)
    : null;
}

/** Leva vencedor e perdedor de uma partida decidida para as próximas. */
function advance(state, key) {
  const match = ownMatch(state, key);
  if (!match || (match.winner !== 0 && match.winner !== 1)) return;
  const winner = carry(match.players[match.winner]);
  const loser = carry(match.players[1 - match.winner]);

  if (match.nextMatch != null) placeInto(state, match.nextMatch, match.nextMatchSlot, winner);
  if (match.nextLoserMatch != null)
    placeInto(state, match.nextLoserMatch, match.nextLoserMatchSlot, loser);

  const reset = resetMatchOf(state, match);
  if (reset) {
    if (match.winner === 1) {
      reset.players = [carry(match.players[0]), carry(match.players[1])];
      reset.skipped = false;
    } else {
      reset.players = [makeTbd(), makeTbd()];
      reset.winner = null;
      reset.skipped = true;
    }
  }
}

/** Desfaz o avanço de uma partida, devolvendo as vagas seguintes a "A definir". */
function retract(state, key) {
  const match = ownMatch(state, key);
  if (!match || (match.winner !== 0 && match.winner !== 1)) return;
  const winner = match.players[match.winner];
  const loser = match.players[1 - match.winner];
  if (match.nextMatch != null) clearSlot(state, match.nextMatch, match.nextMatchSlot, winner);
  if (match.nextLoserMatch != null)
    clearSlot(state, match.nextLoserMatch, match.nextLoserMatchSlot, loser);
  const reset = resetMatchOf(state, match);
  if (reset) {
    reset.players = [makeTbd(), makeTbd()];
    reset.winner = null;
    reset.score = undefined;
    reset.skipped = false;
  }
}

/** Partidas que recebem jogadores desta. */
function downstreamKeys(state, match) {
  const keys = [match.nextMatch, match.nextLoserMatch].filter((k) => k != null).map(String);
  const reset = resetMatchOf(state, match);
  if (reset) keys.push(String(match.resetMatch));
  return keys;
}

/**
 * Antes de mudar o vencedor de uma partida: desfaz em cascata os W.O. que
 * dependem dela. Devolve false se alguma partida seguinte já foi disputada.
 */
function unwindDownstream(state, key) {
  const match = ownMatch(state, key);
  for (const next of downstreamKeys(state, match)) {
    const nextMatch = ownMatch(state, next);
    if (!nextMatch || (nextMatch.winner !== 0 && nextMatch.winner !== 1)) continue;
    if (!nextMatch.walkover) return false;
    if (!unwindDownstream(state, next)) return false;
    retract(state, next);
    nextMatch.winner = null;
    nextMatch.walkover = false;
  }
  return true;
}

/**
 * Encerra por W.O. toda partida com BYE de um lado e o adversário já
 * conhecido, repetindo até nada mudar.
 */
function resolveWalkovers(state) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const key of Object.keys(state.matches)) {
      const match = state.matches[key];
      if (!match || match.skipped || match.winner === 0 || match.winner === 1) continue;
      const [a, b] = match.players;
      if (isTbd(a) || isTbd(b) || (!isBye(a) && !isBye(b))) continue;
      match.winner = isBye(a) && !isBye(b) ? 1 : 0;
      match.walkover = true;
      advance(state, key);
      changed = true;
    }
  }
}

/** Campeão do chaveamento, ou null se ainda não há. */
function getChampion(state) {
  if (!state || !state.matches) return null;
  const matches = Object.values(state.matches);
  const gf = matches.find((m) => m.bracket === 'GF' && !m.isReset);
  let decider = null;
  if (gf) {
    const reset = resetMatchOf(state, gf);
    if (gf.winner === 0) decider = gf;
    else if (gf.winner === 1 && reset && (reset.winner === 0 || reset.winner === 1))
      decider = reset;
    else if (gf.winner === 1 && !reset) decider = gf;
  } else {
    decider = matches.find((m) => m.bracket !== 'LB' && m.nextMatch == null) || null;
    if (decider && decider.winner !== 0 && decider.winner !== 1) decider = null;
  }
  if (!decider) return null;
  const champion = decider.players[decider.winner];
  return isReal(champion) ? { name: champion.name, db_id: champion.db_id } : null;
}

class BracketError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/**
 * Registra o resultado de uma partida e avança os jogadores.
 *
 * @throws {BracketError} NOT_FOUND, NOT_READY (sem os dois jogadores), DRAW
 *   (empate não decide partida de chaveamento) ou DOWNSTREAM_PLAYED (o novo
 *   vencedor mudaria uma partida seguinte já disputada).
 */
function recordMatchResult(state, key, { player1Score, player2Score, winnerIndex = null }) {
  const match = ownMatch(state, key);
  if (!match) throw new BracketError('NOT_FOUND', 'Partida não encontrada no chaveamento.');
  if (match.skipped)
    throw new BracketError('NOT_READY', 'Esta partida de desempate não será disputada.');
  if (!isReal(match.players[0]) || !isReal(match.players[1]))
    throw new BracketError('NOT_READY', 'A partida ainda não tem os dois jogadores definidos.');

  const s1 = player1Score ?? null;
  const s2 = player2Score ?? null;
  let winner = winnerIndex === 0 || winnerIndex === 1 ? winnerIndex : null;
  if (winner === null && s1 !== null && s2 !== null && s1 !== s2) winner = s1 > s2 ? 0 : 1;
  if (winner === null)
    throw new BracketError('DRAW', 'Informe um placar com vencedor: não há empate no chaveamento.');

  const previous = match.winner === 0 || match.winner === 1 ? match.winner : null;
  if (previous !== null && previous !== winner) {
    if (!unwindDownstream(state, key))
      throw new BracketError(
        'DOWNSTREAM_PLAYED',
        'Não é possível trocar o vencedor: a partida seguinte já foi disputada. Corrija-a primeiro.'
      );
    retract(state, key);
  }

  match.score = [s1, s2];
  match.players[0].score = s1;
  match.players[1].score = s2;
  match.winner = winner;
  match.walkover = false;
  if (previous !== winner) {
    advance(state, key);
    resolveWalkovers(state);
  }
  state.champion = getChampion(state);
  return { match, winnerIndex: winner, champion: state.champion };
}

/** Compatibilidade: avança a partida com o vencedor informado ou pelo placar. */
function advancePlayersInBracket(state, completedMatchId, winnerIndexOverride = null) {
  const match = ownMatch(state, completedMatchId);
  if (!match) return state;
  if (winnerIndexOverride === 0 || winnerIndexOverride === 1) match.winner = winnerIndexOverride;
  advance(state, completedMatchId);
  resolveWalkovers(state);
  return state;
}

module.exports = {
  shuffleArray,
  getRoundNames,
  generateSingleEliminationBracket,
  generateDoubleEliminationBracket,
  advancePlayersInBracket,
  recordMatchResult,
  getChampion,
  BracketError,
  isBye,
  isReal,
};
