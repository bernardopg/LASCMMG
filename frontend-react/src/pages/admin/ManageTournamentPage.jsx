import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FaCog,
  FaCrown,
  FaEdit,
  FaExclamationTriangle,
  FaPlus,
  FaSitemap,
  FaSpinner,
} from 'react-icons/fa';
import { Link, useNavigate, useParams } from 'react-router-dom';
import LoadingSpinner from '../../components/ui/loading/LoadingSpinner';
import PageHeader from '../../components/ui/page/PageHeader';
import { useMessage } from '../../context/MessageContext';
import {
  assignPlayerToTournamentAPI,
  generateTournamentBracket,
  getAdminPlayers,
  getPlayers,
  getTournamentDetails,
  getTournamentState,
} from '../../services/api';
import { formatBracketType } from '../../utils/tournamentLabels';

const STATUS_TEXT = {
  'Em Andamento': 'text-green-400',
  Pendente: 'text-amber-400',
  Concluído: 'text-sky-400',
  Cancelado: 'text-red-400',
};

const BRACKET_LABELS = {
  WB: 'Chave superior',
  LB: 'Chave inferior',
  GF: 'Grande Final',
};

const errorText = (err) => err.response?.data?.message || err.message;
const playerName = (p) => p?.name || p?.PlayerName || 'Jogador';
const isReal = (p) => p && p.db_id != null;
const isDecided = (m) => m.winner === 0 || m.winner === 1;

const card = 'rounded-2xl border border-slate-700 bg-slate-800/70 p-5 sm:p-6';
const button =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-50';

/** Uma linha de partida com placar e a ação de lançar/editar. */
const MatchRow = ({ matchKey, match, tournamentId }) => {
  const [first, second] = match.players || [];
  const ready = isReal(first) && isReal(second);
  const decided = isDecided(match);
  const score = Array.isArray(match.score) && match.score[0] != null ? match.score : null;

  let statusText = 'Aguardando jogadores';
  if (match.walkover) statusText = `W.O.: ${playerName(match.players[match.winner])} avança`;
  else if (decided && score) statusText = `Placar: ${score[0]} x ${score[1]}`;
  else if (ready) statusText = 'Pronta para jogar';

  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="break-words text-sm font-medium text-slate-100">
          <span className="text-slate-500">#{matchKey}</span>{' '}
          <span className={decided && match.winner === 0 ? 'text-green-300' : ''}>
            {playerName(first)}
          </span>{' '}
          <span className="text-slate-500">vs</span>{' '}
          <span className={decided && match.winner === 1 ? 'text-green-300' : ''}>
            {playerName(second)}
          </span>
        </p>
        <p className={`text-xs ${ready && !decided ? 'text-amber-300' : 'text-slate-400'}`}>
          {statusText}
        </p>
      </div>
      {ready && !match.walkover && (
        <Link
          to={`/admin/tournaments/${tournamentId}/matches/${matchKey}/score`}
          className={`${button} shrink-0 border border-lime-600/60 text-lime-300 hover:bg-lime-600/15 focus-visible:ring-lime-400`}
        >
          {decided ? 'Editar placar' : 'Lançar placar'}
        </Link>
      )}
    </li>
  );
};

const ManageTournamentPage = () => {
  const { id: tournamentId } = useParams();
  const navigate = useNavigate();
  const { showError, showSuccess } = useMessage();

  const [tournament, setTournament] = useState(null);
  const [players, setPlayers] = useState([]);
  const [availablePlayers, setAvailablePlayers] = useState([]);
  const [selectedPlayerId, setSelectedPlayerId] = useState('');
  const [bracket, setBracket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const fetchTournamentData = useCallback(async () => {
    try {
      const details = await getTournamentDetails(tournamentId);
      const current = details.tournament;
      setTournament(current);

      let state = null;
      if (current?.state_json) {
        try {
          state = JSON.parse(current.state_json);
        } catch {
          showError('Não foi possível ler o chaveamento salvo.');
        }
      } else {
        state = await getTournamentState(tournamentId).catch(() => null);
      }
      setBracket(state);

      const enrolled = await getPlayers(tournamentId);
      setPlayers(enrolled.players || []);

      if (current?.status === 'Pendente') {
        // Jogadores sem torneio podem ser inscritos (um jogador por torneio).
        const all = await getAdminPlayers({ limit: 100 });
        setAvailablePlayers((all.players || []).filter((p) => !p.tournament_id));
      } else {
        setAvailablePlayers([]);
      }
    } catch (err) {
      showError(`Erro ao carregar dados do torneio: ${errorText(err)}`);
      setTournament(null);
    } finally {
      setLoading(false);
    }
  }, [tournamentId, showError]);

  useEffect(() => {
    fetchTournamentData();
  }, [fetchTournamentData]);

  const handleAssignPlayer = async () => {
    if (!selectedPlayerId) return;
    setAssigning(true);
    try {
      await assignPlayerToTournamentAPI(tournamentId, selectedPlayerId);
      showSuccess('Jogador inscrito no torneio.');
      setSelectedPlayerId('');
      await fetchTournamentData();
    } catch (err) {
      showError(`Erro ao inscrever jogador: ${errorText(err)}`);
    } finally {
      setAssigning(false);
    }
  };

  const handleGenerateBracket = async () => {
    setGenerating(true);
    try {
      const result = await generateTournamentBracket(tournamentId);
      showSuccess(result.message || 'Chaveamento gerado.');
      await fetchTournamentData();
    } catch (err) {
      showError(`Erro ao gerar chaveamento: ${errorText(err)}`);
    } finally {
      setGenerating(false);
    }
  };

  // Partidas agrupadas por chave e rodada, na ordem do chaveamento. O
  // desempate da Grande Final some quando não vai ser disputado.
  const groups = useMemo(() => {
    const matches = bracket?.matches ? Object.entries(bracket.matches) : [];
    const ordered = matches.filter(([, m]) => !m.skipped).sort(([a], [b]) => Number(a) - Number(b));
    const map = new Map();
    for (const [key, match] of ordered) {
      const bracketKey = match.bracket || 'WB';
      const groupKey = `${bracketKey}|${match.roundName || 'Rodada'}`;
      if (!map.has(groupKey))
        map.set(groupKey, { bracket: bracketKey, round: match.roundName || 'Rodada', items: [] });
      map.get(groupKey).items.push([key, match]);
    }
    return [...map.values()];
  }, [bracket]);

  const progress = useMemo(() => {
    const all = groups.flatMap((g) => g.items.map(([, m]) => m));
    const real = all.filter((m) => !m.walkover);
    return { done: real.filter(isDecided).length, total: real.length };
  }, [groups]);

  if (loading) {
    return (
      <div className="flex min-h-[calc(100vh-10rem)] items-center justify-center">
        <LoadingSpinner size="lg" message="Carregando o torneio..." />
      </div>
    );
  }

  if (!tournament) {
    return (
      <div className="mx-auto w-full max-w-3xl py-12 text-center">
        <FaExclamationTriangle className="mx-auto mb-4 text-5xl text-red-400" aria-hidden="true" />
        <h1 className="text-2xl font-semibold text-red-300">Torneio não encontrado.</h1>
        <button
          type="button"
          onClick={() => navigate('/admin/tournaments')}
          className={`${button} mt-6 bg-lime-600 text-white hover:bg-lime-500 focus-visible:ring-lime-400`}
        >
          Voltar para a lista de torneios
        </button>
      </div>
    );
  }

  const pending = tournament.status === 'Pendente';
  const champion = bracket?.champion;
  const isDouble = groups.some((g) => g.bracket !== 'WB');

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title={tournament.name}
        subtitle="Gerenciar torneio"
        icon={FaCog}
        smallMargin
        actions={
          <>
            <Link
              to={`/admin/tournaments/${tournamentId}/edit`}
              className={`${button} border border-slate-600 text-slate-200 hover:border-lime-500 hover:text-lime-300 focus-visible:ring-lime-400`}
            >
              <FaEdit aria-hidden="true" /> Editar dados
            </Link>
            <Link
              to={`/brackets/${tournamentId}`}
              className={`${button} bg-lime-600 text-white hover:bg-lime-500 focus-visible:ring-lime-400`}
            >
              <FaSitemap aria-hidden="true" /> Ver chaveamento
            </Link>
          </>
        }
      />

      {champion && (
        <div className="flex items-center gap-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5">
          <FaCrown className="h-8 w-8 shrink-0 text-amber-400" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-300">Campeão</p>
            <p className="break-words text-xl font-bold text-slate-100">{champion.name}</p>
          </div>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Status', tournament.status, STATUS_TEXT[tournament.status] || 'text-slate-200'],
          [
            'Jogadores',
            `${players.length} / ${tournament.num_players_expected || '—'}`,
            'text-slate-100',
          ],
          ['Formato', formatBracketType(tournament.bracket_type), 'text-slate-100'],
          [
            'Partidas',
            progress.total ? `${progress.done} / ${progress.total}` : '—',
            'text-slate-100',
          ],
        ].map(([label, value, color]) => (
          <div
            key={label}
            className="min-w-0 rounded-xl border border-slate-700 bg-slate-800/70 p-4"
          >
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {label}
            </dt>
            <dd className={`mt-1 break-words text-base font-bold sm:text-lg ${color}`}>{value}</dd>
          </div>
        ))}
      </dl>

      {pending && (
        <section className={card} aria-labelledby="enroll-title">
          <h2 id="enroll-title" className="text-lg font-semibold text-slate-100">
            Inscrições
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Inscreva os jogadores e gere o chaveamento. Depois disso a lista fica fechada.
          </p>

          {availablePlayers.length > 0 ? (
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <label htmlFor="player-to-add" className="sr-only">
                Jogador para inscrever
              </label>
              <select
                id="player-to-add"
                value={selectedPlayerId}
                onChange={(e) => setSelectedPlayerId(e.target.value)}
                disabled={assigning}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-600 bg-slate-700 px-3 text-sm text-slate-100 focus:border-lime-500 focus:outline-none focus:ring-2 focus:ring-lime-500"
              >
                <option value="">Escolha um jogador</option>
                {availablePlayers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.nickname ? ` (${p.nickname})` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAssignPlayer}
                disabled={assigning || !selectedPlayerId}
                className={`${button} bg-lime-600 text-white hover:bg-lime-500 focus-visible:ring-lime-400`}
              >
                {assigning ? (
                  <FaSpinner className="animate-spin" aria-hidden="true" />
                ) : (
                  <FaPlus aria-hidden="true" />
                )}
                Inscrever
              </button>
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-400">
              Nenhum jogador livre para inscrever.{' '}
              <Link to="/admin/players/create" className="text-lime-400 underline">
                Cadastrar jogador
              </Link>
            </p>
          )}

          <div className="mt-5 flex flex-col gap-2 border-t border-slate-700 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-400">
              {players.length < 2
                ? 'São necessários pelo menos 2 jogadores para gerar o chaveamento.'
                : `${players.length} jogadores prontos para o chaveamento.`}
            </p>
            <button
              type="button"
              onClick={handleGenerateBracket}
              disabled={generating || players.length < 2}
              className={`${button} bg-emerald-600 text-white hover:bg-emerald-500 focus-visible:ring-emerald-400`}
            >
              {generating ? (
                <FaSpinner className="animate-spin" aria-hidden="true" />
              ) : (
                <FaSitemap aria-hidden="true" />
              )}
              {generating ? 'Gerando...' : 'Gerar chaveamento'}
            </button>
          </div>
        </section>
      )}

      <section className={card} aria-labelledby="players-title">
        <h2 id="players-title" className="text-lg font-semibold text-slate-100">
          Jogadores inscritos ({players.length})
        </h2>
        {players.length > 0 ? (
          <ul className="list-none pl-0 space-y-0 mt-4 flex flex-wrap gap-2">
            {players.map((p) => (
              <li key={p.id}>
                <Link
                  to={`/players/${p.id}`}
                  className="inline-flex min-h-9 items-center rounded-full border border-slate-600 bg-slate-900/50 px-3 text-sm text-slate-200 hover:border-lime-500 hover:text-lime-300"
                >
                  {playerName(p)}
                  {p.nickname || p.Nickname ? (
                    <span className="ml-1 text-slate-400">({p.nickname || p.Nickname})</span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-400">Nenhum jogador inscrito.</p>
        )}
      </section>

      <section className={card} aria-labelledby="matches-title">
        <h2 id="matches-title" className="text-lg font-semibold text-slate-100">
          Partidas e resultados
        </h2>
        {groups.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">
            {pending
              ? 'Gere o chaveamento para ver as partidas.'
              : 'Este torneio não tem chaveamento.'}
          </p>
        ) : (
          <div className="mt-2 divide-y divide-slate-700/70">
            {groups.map((group) => (
              <div key={`${group.bracket}-${group.round}`} className="py-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-lime-400">
                  {isDouble && group.bracket !== 'GF' ? `${BRACKET_LABELS[group.bracket]} · ` : ''}
                  {group.round.replace(/^(WB|LB) /, '')}
                </h3>
                <ul className="list-none pl-0 space-y-0 divide-y divide-slate-700/50">
                  {group.items.map(([key, match]) => (
                    <MatchRow key={key} matchKey={key} match={match} tournamentId={tournamentId} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default ManageTournamentPage;
