import { describe, it, expect } from 'vitest';
import bracketUtils from '../../lib/utils/bracketUtils';

const {
  generateSingleEliminationBracket,
  generateDoubleEliminationBracket,
  recordMatchResult,
  getChampion,
  isReal,
} = bracketUtils;

const makePlayers = (n) =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `Jogador ${i + 1}`, nickname: '' }));

const readyMatches = (state) =>
  Object.entries(state.matches).filter(
    ([, m]) =>
      !m.skipped && m.winner !== 0 && m.winner !== 1 && isReal(m.players[0]) && isReal(m.players[1])
  );

/** Joga todas as partidas prontas até não sobrar nenhuma; `pick` escolhe o vencedor. */
function playOut(state, pick) {
  const losses = new Map();
  let played = 0;
  for (let guard = 0; guard < 500; guard++) {
    const ready = readyMatches(state);
    if (!ready.length) break;
    const [key, match] = ready[0];
    const winner = pick(match, key);
    recordMatchResult(state, key, {
      player1Score: winner === 0 ? 7 : 3,
      player2Score: winner === 0 ? 3 : 7,
    });
    const loser = match.players[1 - winner].db_id;
    losses.set(loser, (losses.get(loser) || 0) + 1);
    played++;
  }
  return { losses, played };
}

const lowerIdWins = (m) => (m.players[0].db_id < m.players[1].db_id ? 0 : 1);
const higherIdWins = (m) => (m.players[0].db_id > m.players[1].db_id ? 0 : 1);

describe('Eliminação simples', () => {
  for (let n = 2; n <= 17; n++) {
    it(`termina com campeão e n-1 partidas para ${n} jogadores`, () => {
      const state = generateSingleEliminationBracket(makePlayers(n), {});
      const { losses, played } = playOut(state, lowerIdWins);
      expect(played).toBe(n - 1);
      expect(getChampion(state)).toEqual({ name: 'Jogador 1', db_id: 1 });
      for (let id = 2; id <= n; id++) expect(losses.get(id)).toBe(1);
      expect(readyMatches(state)).toHaveLength(0);
    });
  }

  it('nunca põe dois BYEs na mesma partida', () => {
    for (let n = 2; n <= 17; n++) {
      const state = generateSingleEliminationBracket(makePlayers(n), {});
      for (const m of Object.values(state.matches)) {
        expect(m.players.every((p) => p.isBye)).toBe(false);
      }
    }
  });
});

describe('Dupla eliminação', () => {
  for (let n = 2; n <= 17; n++) {
    it(`todos perdem duas vezes, exceto o campeão, para ${n} jogadores`, () => {
      const state = generateDoubleEliminationBracket(makePlayers(n), {});
      const { losses } = playOut(state, lowerIdWins);
      const champion = getChampion(state);
      expect(champion).toEqual({ name: 'Jogador 1', db_id: 1 });
      expect(losses.get(1) || 0).toBe(0);
      for (let id = 2; id <= n; id++) expect(losses.get(id)).toBe(2);
    });

    it(`campeão vindo da chave inferior força o desempate (${n} jogadores)`, () => {
      const state = generateDoubleEliminationBracket(makePlayers(n), {});
      // Jogador 1 vence tudo, menos a final da chave superior; depois vence a Grande Final.
      const { losses } = playOut(state, (m) => {
        const ids = m.players.map((p) => p.db_id);
        if (m.roundName === 'WB Final' && ids.includes(1)) return ids[0] === 1 ? 1 : 0;
        return ids[0] === 1 ? 0 : ids[1] === 1 ? 1 : lowerIdWins(m);
      });
      const champion = getChampion(state);
      expect(champion?.db_id).toBe(1);
      expect(losses.get(1)).toBe(1);
      const reset = Object.values(state.matches).find((m) => m.isReset);
      expect(reset.skipped).toBe(false);
      expect(reset.winner === 0 || reset.winner === 1).toBe(true);
    });
  }

  it('pula o desempate quando o campeão da chave superior vence a Grande Final', () => {
    const state = generateDoubleEliminationBracket(makePlayers(6), {});
    playOut(state, higherIdWins);
    const reset = Object.values(state.matches).find((m) => m.isReset);
    expect(reset.skipped).toBe(true);
    expect(getChampion(state)).toEqual({ name: 'Jogador 6', db_id: 6 });
  });
});

describe('Correção de resultados', () => {
  it('troca o vencedor e devolve a vaga seguinte ao novo vencedor', () => {
    const state = generateSingleEliminationBracket(makePlayers(4), {});
    const [key, match] = readyMatches(state)[0];
    recordMatchResult(state, key, { player1Score: 7, player2Score: 2 });
    const next = state.matches[match.nextMatch];
    expect(next.players[match.nextMatchSlot].db_id).toBe(match.players[0].db_id);

    recordMatchResult(state, key, { player1Score: 2, player2Score: 7 });
    expect(next.players[match.nextMatchSlot].db_id).toBe(match.players[1].db_id);
    expect(next.players.filter((p) => p.db_id === match.players[0].db_id)).toHaveLength(0);
  });

  it('recusa trocar o vencedor depois que a partida seguinte foi disputada', () => {
    const state = generateSingleEliminationBracket(makePlayers(4), {});
    playOut(state, lowerIdWins);
    const first = Object.entries(state.matches).find(([, m]) => m.nextMatch != null);
    const [key, match] = first;
    const flipped = match.winner === 0 ? [2, 7] : [7, 2];
    expect(() =>
      recordMatchResult(state, key, { player1Score: flipped[0], player2Score: flipped[1] })
    ).toThrow(expect.objectContaining({ code: 'DOWNSTREAM_PLAYED' }));
  });

  it('aceita mudar só o placar sem trocar o vencedor', () => {
    const state = generateSingleEliminationBracket(makePlayers(4), {});
    playOut(state, lowerIdWins);
    const [key, match] = Object.entries(state.matches).find(([, m]) => m.nextMatch != null);
    const scores = match.winner === 0 ? [9, 8] : [8, 9];
    const result = recordMatchResult(state, key, {
      player1Score: scores[0],
      player2Score: scores[1],
    });
    expect(result.match.score).toEqual(scores);
  });

  it('desfaz o campeão quando a final é corrigida', () => {
    const state = generateSingleEliminationBracket(makePlayers(2), {});
    playOut(state, lowerIdWins);
    expect(getChampion(state)?.db_id).toBe(1);
    const [key, match] = Object.entries(state.matches)[0];
    const flipped = match.winner === 0 ? [1, 5] : [5, 1];
    const result = recordMatchResult(state, key, {
      player1Score: flipped[0],
      player2Score: flipped[1],
    });
    expect(result.champion?.db_id).toBe(2);
  });

  it('recusa empate e partida sem os dois jogadores', () => {
    const state = generateDoubleEliminationBracket(makePlayers(4), {});
    const [key] = readyMatches(state)[0];
    expect(() => recordMatchResult(state, key, { player1Score: 3, player2Score: 3 })).toThrow(
      expect.objectContaining({ code: 'DRAW' })
    );
    const gfKey = Object.keys(state.matches).find((k) => state.matches[k].bracket === 'GF');
    expect(() => recordMatchResult(state, gfKey, { player1Score: 3, player2Score: 1 })).toThrow(
      expect.objectContaining({ code: 'NOT_READY' })
    );
  });

  it('corrige uma partida cujo perdedor ganhou por W.O. na chave inferior', () => {
    // 3 jogadores: um BYE na primeira rodada leva o perdedor da outra partida a um W.O.
    const state = generateDoubleEliminationBracket(makePlayers(3), {});
    const [key, match] = readyMatches(state)[0];
    recordMatchResult(state, key, { player1Score: 7, player2Score: 1 });
    const firstLoser = match.players[1].db_id;
    recordMatchResult(state, key, { player1Score: 1, player2Score: 7 });
    const secondLoser = match.players[0].db_id;
    const lbHolders = Object.values(state.matches)
      .filter((m) => m.bracket === 'LB')
      .flatMap((m) => m.players.map((p) => p.db_id))
      .filter(Boolean);
    expect(lbHolders).toContain(secondLoser);
    expect(lbHolders).not.toContain(firstLoser);
  });
});
