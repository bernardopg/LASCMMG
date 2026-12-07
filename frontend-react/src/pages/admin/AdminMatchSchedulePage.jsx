import { useCallback, useEffect, useMemo, useState } from 'react';
import { FaCalendarAlt, FaCheck, FaSave, FaSpinner } from 'react-icons/fa';
import LoadingSpinner from '../../components/ui/loading/LoadingSpinner';
import PageHeader from '../../components/ui/page/PageHeader';
import { useMessage } from '../../context/MessageContext';
import { useTournament } from '../../context/TournamentContext';
import api, { getTournamentState } from '../../services/api';

/** ISO (UTC) para o valor de um <input type="datetime-local"> no fuso local. */
const toLocalInput = (iso) => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
};

const formatWhen = (iso) =>
  new Date(iso).toLocaleString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

const isReal = (p) => p && p.db_id != null;

/**
 * Agenda das partidas de um torneio: só as que já têm os dois jogadores e
 * ainda não foram jogadas. Grava em PATCH /matches/:id/schedule.
 */
const AdminMatchSchedulePage = () => {
  const { tournaments, currentTournament } = useTournament();
  const { showError, showSuccess } = useMessage();
  const [selectedId, setSelectedId] = useState('');
  const tournamentId = String(selectedId || currentTournament?.id || '');
  const options = (Array.isArray(tournaments) ? tournaments : []).filter(
    (t) => t.status !== 'Cancelado'
  );

  const [matches, setMatches] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [savingKey, setSavingKey] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchMatches = useCallback(async () => {
    if (!tournamentId) return;
    setLoading(true);
    try {
      const state = await getTournamentState(tournamentId);
      const list = Object.entries(state?.matches || {})
        .map(([key, m]) => ({ ...m, key }))
        .filter(
          (m) =>
            !m.skipped &&
            m.winner !== 0 &&
            m.winner !== 1 &&
            isReal(m.players?.[0]) &&
            isReal(m.players?.[1])
        )
        .sort((a, b) => Number(a.key) - Number(b.key));
      setMatches(list);
      setDrafts(Object.fromEntries(list.map((m) => [m.key, toLocalInput(m.schedule)])));
    } catch (err) {
      showError(`Erro ao carregar partidas: ${err.response?.data?.message || err.message}`);
      setMatches([]);
    } finally {
      setLoading(false);
    }
  }, [tournamentId, showError]);

  useEffect(() => {
    fetchMatches();
  }, [fetchMatches]);

  const save = async (match) => {
    const value = drafts[match.key];
    if (!value) return;
    setSavingKey(match.key);
    try {
      const iso = new Date(value).toISOString();
      await api.patch(`/api/tournaments/${tournamentId}/matches/${match.key}/schedule`, {
        schedule: iso,
      });
      setMatches((prev) => prev.map((m) => (m.key === match.key ? { ...m, schedule: iso } : m)));
      showSuccess('Partida agendada.');
    } catch (err) {
      showError(`Erro ao agendar: ${err.response?.data?.message || err.message}`);
    } finally {
      setSavingKey(null);
    }
  };

  const scheduledCount = useMemo(() => matches.filter((m) => m.schedule).length, [matches]);

  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader
        title="Agenda de partidas"
        icon={FaCalendarAlt}
        description="Defina dia e hora das partidas que já têm os dois jogadores."
      />

      <div className="mb-6 rounded-2xl border border-slate-700 bg-slate-800/70 p-4 sm:p-5">
        <label htmlFor="schedule-tournament" className="block text-sm font-medium text-slate-300">
          Torneio
        </label>
        <select
          id="schedule-tournament"
          className="mt-1 min-h-11 w-full rounded-lg border border-slate-600 bg-slate-700 px-3 text-sm text-slate-100 focus:border-lime-500 focus:outline-none focus:ring-2 focus:ring-lime-500"
          value={tournamentId}
          onChange={(e) => setSelectedId(e.target.value)}
        >
          <option value="" disabled>
            {options.length ? 'Selecione um torneio' : 'Nenhum torneio cadastrado'}
          </option>
          {options.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} · {t.status}
            </option>
          ))}
        </select>
      </div>

      <section className="rounded-2xl border border-slate-700 bg-slate-800/60">
        {!tournamentId ? (
          <p className="px-6 py-14 text-center text-slate-400">
            Selecione um torneio para agendar as partidas.
          </p>
        ) : loading ? (
          <div className="py-14">
            <LoadingSpinner message="Carregando partidas..." />
          </div>
        ) : matches.length === 0 ? (
          <p className="px-6 py-14 text-center text-slate-400">
            Nenhuma partida pronta para agendar. Elas aparecem quando os dois jogadores estão
            definidos.
          </p>
        ) : (
          <>
            <p className="border-b border-slate-700 px-4 py-3 text-sm text-slate-400 sm:px-6">
              {scheduledCount} de {matches.length} partidas agendadas
            </p>
            <ul className="list-none pl-0 space-y-0 divide-y divide-slate-700">
              {matches.map((match) => {
                const [a, b] = match.players;
                const draft = drafts[match.key] || '';
                const unchanged = draft === toLocalInput(match.schedule);
                const saving = savingKey === match.key;
                return (
                  <li
                    key={match.key}
                    className="grid gap-3 p-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
                  >
                    <div className="min-w-0">
                      <p className="break-words font-medium text-slate-100">
                        {a.name} <span className="text-slate-500">vs</span> {b.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        #{match.key} · {match.roundName}
                        {match.schedule ? (
                          <span className="ml-2 inline-flex items-center gap-1 text-green-300">
                            <FaCheck aria-hidden="true" /> {formatWhen(match.schedule)}
                          </span>
                        ) : (
                          <span className="ml-2 text-amber-300">sem data</span>
                        )}
                      </p>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <label className="sr-only" htmlFor={`when-${match.key}`}>
                        Data e hora da partida {match.key}
                      </label>
                      <input
                        id={`when-${match.key}`}
                        type="datetime-local"
                        value={draft}
                        onChange={(e) =>
                          setDrafts((prev) => ({ ...prev, [match.key]: e.target.value }))
                        }
                        className="min-h-11 min-w-0 rounded-lg border border-slate-600 bg-slate-700 px-3 text-sm text-slate-100 [color-scheme:dark] focus:border-lime-500 focus:outline-none focus:ring-2 focus:ring-lime-500"
                      />
                      <button
                        type="button"
                        onClick={() => save(match)}
                        disabled={!draft || unchanged || saving}
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                      >
                        {saving ? (
                          <FaSpinner className="animate-spin" aria-hidden="true" />
                        ) : (
                          <FaSave aria-hidden="true" />
                        )}
                        Salvar
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
};

export default AdminMatchSchedulePage;
