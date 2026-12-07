import { useEffect, useMemo, useState } from 'react';
import { FaCrown, FaDownload, FaFileAlt } from 'react-icons/fa';
import { Link } from 'react-router-dom';
import LoadingSpinner from '../../components/ui/loading/LoadingSpinner';
import PageHeader from '../../components/ui/page/PageHeader';
import { useMessage } from '../../context/MessageContext';
import { getAdminPlayers, getTournamentState, getTournaments } from '../../services/api';
import { formatBracketType } from '../../utils/tournamentLabels';

const dateFormat = (date) =>
  date ? new Date(date).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '—';

/** Partidas decididas em quadra (W.O. e desempates não disputados ficam de fora). */
function bracketProgress(state) {
  const matches = Object.values(state?.matches || {}).filter((m) => !m.skipped && !m.walkover);
  const played = matches.filter((m) => m.winner === 0 || m.winner === 1).length;
  return { played, total: matches.length, champion: state?.champion?.name || null };
}

/** Gera e baixa um CSV (separador ";", que o Excel em português abre direto). */
function downloadCsv(fileName, header, rows) {
  const escape = (value) => {
    const text = value === null || value === undefined ? '' : String(value);
    // Evita que uma célula comece com fórmula ao abrir na planilha.
    const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
    return /[;"\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const csv = [header, ...rows].map((row) => row.map(escape).join(';')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

const ExportButton = ({ onClick, disabled }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-600 px-3 text-sm text-slate-200 hover:border-lime-500 hover:text-lime-300 disabled:opacity-40"
  >
    <FaDownload aria-hidden="true" /> Exportar CSV
  </button>
);

const AdminReportsPage = () => {
  const { showError } = useMessage();
  const [tournaments, setTournaments] = useState([]);
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [tournamentData, playerData] = await Promise.all([
          getTournaments(),
          getAdminPlayers({ limit: 100 }),
        ]);
        const list = tournamentData.tournaments || [];
        const states = await Promise.all(
          list.map((t) =>
            t.status === 'Pendente' ? null : getTournamentState(t.id).catch(() => null)
          )
        );
        if (!active) return;
        setTournaments(list.map((t, i) => ({ ...t, ...bracketProgress(states[i]) })));
        setPlayers(playerData.players || []);
      } catch (err) {
        if (active)
          showError(`Erro ao montar os relatórios: ${err.response?.data?.message || err.message}`);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [showError]);

  const ranking = useMemo(
    () =>
      players
        .filter((p) => (p.games_played || 0) > 0)
        .map((p) => ({
          ...p,
          rate: p.games_played ? Math.round(((p.wins || 0) / p.games_played) * 100) : 0,
        }))
        .sort((a, b) => b.wins - a.wins || b.rate - a.rate || a.name.localeCompare(b.name)),
    [players]
  );

  const totals = useMemo(() => {
    const byStatus = (status) => tournaments.filter((t) => t.status === status).length;
    return [
      ['Torneios', tournaments.length],
      ['Em andamento', byStatus('Em Andamento')],
      ['Concluídos', byStatus('Concluído')],
      ['Partidas jogadas', tournaments.reduce((sum, t) => sum + (t.played || 0), 0)],
    ];
  }, [tournaments]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <LoadingSpinner size="lg" message="Montando os relatórios..." />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <PageHeader
        title="Relatórios"
        icon={FaFileAlt}
        description="Andamento dos torneios e desempenho dos jogadores, com exportação para planilha."
        smallMargin
      />

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {totals.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-slate-700 bg-slate-800/70 p-4">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {label}
            </dt>
            <dd className="mt-1 text-2xl font-bold text-slate-100">{value}</dd>
          </div>
        ))}
      </dl>

      <section
        className="rounded-2xl border border-slate-700 bg-slate-800/60"
        aria-labelledby="rep-t"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 p-4 sm:px-6">
          <h2 id="rep-t" className="text-lg font-semibold text-slate-100">
            Torneios
          </h2>
          <ExportButton
            disabled={!tournaments.length}
            onClick={() =>
              downloadCsv(
                'torneios.csv',
                [
                  'Torneio',
                  'Data',
                  'Status',
                  'Formato',
                  'Vagas',
                  'Partidas jogadas',
                  'Partidas',
                  'Campeão',
                ],
                tournaments.map((t) => [
                  t.name,
                  dateFormat(t.date),
                  t.status,
                  formatBracketType(t.bracket_type),
                  t.num_players_expected,
                  t.played,
                  t.total,
                  t.champion,
                ])
              )
            }
          />
        </div>
        {tournaments.length === 0 ? (
          <p className="p-6 text-sm text-slate-400">Nenhum torneio cadastrado.</p>
        ) : (
          <ul className="list-none pl-0 space-y-0 divide-y divide-slate-700">
            {tournaments.map((t) => {
              const percent = t.total ? Math.round((t.played / t.total) * 100) : 0;
              return (
                <li
                  key={t.id}
                  className="grid gap-3 p-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_14rem] md:items-center"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/admin/tournaments/${t.id}/manage`}
                      className="break-words font-medium text-slate-100 hover:text-lime-300"
                    >
                      {t.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {dateFormat(t.date)} · {t.status} · {formatBracketType(t.bracket_type)}
                    </p>
                    {t.champion && (
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-amber-300">
                        <FaCrown aria-hidden="true" /> {t.champion}
                      </p>
                    )}
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>Partidas</span>
                      <span className="tabular-nums">
                        {t.total ? `${t.played} / ${t.total}` : 'Sem chaveamento'}
                      </span>
                    </div>
                    <div
                      className="mt-1 h-2 overflow-hidden rounded-full bg-slate-700"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={percent}
                      aria-label={`Progresso de ${t.name}`}
                    >
                      <div
                        className="h-full rounded-full bg-lime-500"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section
        className="rounded-2xl border border-slate-700 bg-slate-800/60"
        aria-labelledby="rep-p"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 p-4 sm:px-6">
          <h2 id="rep-p" className="text-lg font-semibold text-slate-100">
            Ranking de jogadores
          </h2>
          <ExportButton
            disabled={!ranking.length}
            onClick={() =>
              downloadCsv(
                'ranking-jogadores.csv',
                [
                  'Posição',
                  'Jogador',
                  'Apelido',
                  'Partidas',
                  'Vitórias',
                  'Derrotas',
                  'Aproveitamento (%)',
                ],
                ranking.map((p, i) => [
                  i + 1,
                  p.name,
                  p.nickname,
                  p.games_played,
                  p.wins,
                  p.losses,
                  p.rate,
                ])
              )
            }
          />
        </div>
        {ranking.length === 0 ? (
          <p className="p-6 text-sm text-slate-400">Nenhum jogador disputou partidas ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th scope="col" className="px-4 py-3 sm:px-6">
                    #
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Jogador
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Partidas
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    V
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    D
                  </th>
                  <th scope="col" className="px-4 py-3 text-right sm:px-6">
                    Aproveit.
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700 text-slate-200">
                {ranking.map((p, i) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 tabular-nums text-slate-400 sm:px-6">{i + 1}</td>
                    <td className="px-4 py-3">
                      <Link to={`/players/${p.id}`} className="hover:text-lime-300">
                        {p.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{p.games_played}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-green-300">{p.wins}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-red-300">{p.losses}</td>
                    <td className="px-4 py-3 text-right tabular-nums sm:px-6">{p.rate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default AdminReportsPage;
