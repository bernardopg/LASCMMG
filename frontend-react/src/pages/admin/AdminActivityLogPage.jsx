import { useCallback, useEffect, useState } from 'react';
import { FaHistory, FaSyncAlt } from 'react-icons/fa';
import { Link } from 'react-router-dom';
import LoadingSpinner from '../../components/ui/loading/LoadingSpinner';
import PageHeader from '../../components/ui/page/PageHeader';
import { useMessage } from '../../context/MessageContext';
import { getActivityLog } from '../../services/api';

const PAGE_SIZE = 25;

/** Texto de cada ação registrada pelo backend. */
const ACTION_LABELS = {
  TOURNAMENT_CREATE: 'Criou um torneio',
  TOURNAMENT_UPDATE: 'Editou um torneio',
  TOURNAMENT_STATUS: 'Mudou o status de um torneio',
  TOURNAMENT_IMPORT: 'Importou torneios',
  BRACKET_GENERATE: 'Gerou o chaveamento',
  BRACKET_RESET: 'Reiniciou o chaveamento',
  PLAYER_ASSIGN: 'Inscreveu um jogador',
  MATCH_RESULT: 'Registrou um placar',
  MATCH_SCHEDULE: 'Agendou uma partida',
  PLAYER_CREATE: 'Cadastrou um jogador',
  PLAYER_UPDATE: 'Editou um jogador',
  PLAYER_DELETE: 'Enviou um jogador para a lixeira',
  PLAYER_IMPORT: 'Importou jogadores',
  SCORE_UPDATE: 'Editou um placar',
  SCORE_DELETE: 'Enviou um placar para a lixeira',
  TRASH_RESTORE: 'Restaurou um item da lixeira',
  TRASH_PURGE: 'Excluiu um item de vez',
  ADMIN_CREATE: 'Criou um administrador',
  BACKUP_CREATE: 'Criou um backup',
  BACKUP_RESTORE: 'Restaurou um backup',
  BACKUP_DELETE: 'Excluiu um backup',
  HONEYPOT_CONFIG: 'Alterou os honeypots',
  IP_BLOCK: 'Bloqueou um IP',
  IP_UNBLOCK: 'Desbloqueou um IP',
  ADMIN_LOGIN_SUCCESS: 'Entrou no painel',
  ADMIN_LOGIN_FAILURE: 'Falhou ao entrar',
};

const FIELD_LABELS = {
  name: 'nome',
  description: 'descrição',
  date: 'data',
  entry_fee: 'taxa de inscrição',
  prize_pool: 'premiação',
  rules: 'regras',
  num_players_expected: 'número de jogadores',
  bracket_type: 'formato',
};

const ACTION_GROUPS = [
  ['', 'Todas as ações'],
  ['TOURNAMENT_CREATE', 'Torneios criados'],
  ['BRACKET_GENERATE', 'Chaveamentos gerados'],
  ['MATCH_RESULT', 'Placares'],
  ['PLAYER_CREATE', 'Jogadores cadastrados'],
  ['PLAYER_DELETE', 'Jogadores excluídos'],
  ['TRASH_RESTORE', 'Restaurações'],
  ['BACKUP_CREATE', 'Backups'],
  ['ADMIN_LOGIN_SUCCESS', 'Acessos'],
  ['ADMIN_LOGIN_FAILURE', 'Acessos recusados'],
];

const formatWhen = (iso) =>
  new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/** Link para o que a ação alterou, quando ainda faz sentido abrir. */
const targetLink = (entry) => {
  if (!entry.entityId) return null;
  if (entry.entity === 'tournament') return `/admin/tournaments/${entry.entityId}/manage`;
  if (entry.entity === 'player' && entry.action !== 'PLAYER_DELETE')
    return `/players/${entry.entityId}`;
  return null;
};

const AdminActivityLogPage = () => {
  const { showError } = useMessage();
  const [entries, setEntries] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalItems: 0 });
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getActivityLog({ page, pageSize: PAGE_SIZE, action });
      setEntries(data.entries || []);
      setPagination(data.pagination || { page: 1, totalPages: 1, totalItems: 0 });
    } catch (err) {
      showError(`Erro ao carregar o log: ${err.response?.data?.message || err.message}`);
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [page, action, showError]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, pagination.totalPages || 1);

  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader
        title="Log de atividades"
        icon={FaHistory}
        description="Alterações feitas por administradores e acessos ao painel, da mais recente para a mais antiga."
        actions={
          <>
            <label className="sr-only" htmlFor="activity-filter">
              Filtrar por ação
            </label>
            <select
              id="activity-filter"
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
              className="min-h-11 rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm text-slate-100 focus:border-lime-500 focus:outline-none focus:ring-2 focus:ring-lime-500"
            >
              {ACTION_GROUPS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-600 px-3 text-sm text-slate-200 hover:border-lime-500 hover:text-lime-300 disabled:opacity-50"
            >
              <FaSyncAlt className={loading ? 'animate-spin' : ''} aria-hidden="true" />
              Atualizar
            </button>
          </>
        }
      />

      <section className="rounded-2xl border border-slate-700 bg-slate-800/60">
        {loading ? (
          <div className="py-16">
            <LoadingSpinner message="Carregando o log..." />
          </div>
        ) : entries.length === 0 ? (
          <p className="px-6 py-16 text-center text-slate-400">
            Nenhuma atividade registrada{action ? ' para este filtro' : ''}.
          </p>
        ) : (
          <ol
            className="list-none pl-0 space-y-0 divide-y divide-slate-700"
            aria-label="Atividades"
          >
            {entries.map((entry) => {
              const href = targetLink(entry);
              const label = ACTION_LABELS[entry.action] || entry.action;
              const failed = entry.action === 'ADMIN_LOGIN_FAILURE';
              return (
                <li
                  key={entry.id}
                  className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6"
                >
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-medium ${failed ? 'text-red-300' : 'text-slate-100'}`}
                    >
                      {label}
                      {entry.field && FIELD_LABELS[entry.field]
                        ? ` (${FIELD_LABELS[entry.field]})`
                        : ''}
                      {href && (
                        <>
                          {' · '}
                          <Link
                            to={href}
                            className="text-lime-400 underline-offset-2 hover:underline"
                          >
                            abrir
                          </Link>
                        </>
                      )}
                    </p>
                    <p className="break-all text-xs text-slate-400">
                      {entry.username || 'Sistema'}
                      {entry.ipAddress ? ` · IP ${entry.ipAddress}` : ''}
                    </p>
                  </div>
                  <time
                    dateTime={entry.timestamp}
                    className="shrink-0 text-xs tabular-nums text-slate-400"
                  >
                    {formatWhen(entry.timestamp)}
                  </time>
                </li>
              );
            })}
          </ol>
        )}

        {totalPages > 1 && (
          <nav
            className="flex items-center justify-between gap-3 border-t border-slate-700 px-4 py-3 text-sm text-slate-300 sm:px-6"
            aria-label="Paginação do log"
          >
            <span>
              Página {page} de {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1 || loading}
                className="min-h-11 rounded-lg border border-slate-600 px-3 hover:bg-slate-700 disabled:opacity-40"
              >
                Anterior
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}
                className="min-h-11 rounded-lg border border-slate-600 px-3 hover:bg-slate-700 disabled:opacity-40"
              >
                Próxima
              </button>
            </div>
          </nav>
        )}
      </section>
    </div>
  );
};

export default AdminActivityLogPage;
