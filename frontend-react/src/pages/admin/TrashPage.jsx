import { useCallback, useEffect, useState } from 'react';
import { FaTrashAlt, FaUndo } from 'react-icons/fa';
import LoadingSpinner from '../../components/ui/loading/LoadingSpinner';
import { useConfirm } from '../../components/ui/feedback/ConfirmDialog';
import PageHeader from '../../components/ui/page/PageHeader';
import { useMessage } from '../../context/MessageContext';
import { getTrashItems, permanentlyDeleteTrashItem, restoreTrashItem } from '../../services/api';
import { formatDateTimeReadable } from '../../utils/dateUtils';

const PAGE_SIZE = 10;

const TYPES = {
  player: { label: 'Jogador', badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  score: { label: 'Placar', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  tournament: { label: 'Torneio', badge: 'bg-green-500/15 text-green-300 border-green-500/30' },
};

const describe = (item) => {
  switch (item.type) {
    case 'player':
      return item.name || item.nickname || `Jogador #${item.id}`;
    case 'score':
      return `${item.player1_name || 'Jogador 1'} ${item.player1_score ?? 0} x ${
        item.player2_score ?? 0
      } ${item.player2_name || 'Jogador 2'}`;
    case 'tournament':
      return item.name || `Torneio ${item.id}`;
    default:
      return `Item ${item.id}`;
  }
};

const errorText = (err) => err.response?.data?.message || err.message || 'Erro desconhecido';

const TrashPage = () => {
  const { showSuccess, showError } = useMessage();
  const [confirm, confirmDialog] = useConfirm();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [typeFilter, setTypeFilter] = useState('');
  const [busyKey, setBusyKey] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getTrashItems({ page, limit: PAGE_SIZE, itemType: typeFilter || null });
      setItems(data.items || []);
      setTotalPages(data.totalPages || 1);
      setTotalItems(data.totalItems ?? (data.items || []).length);
    } catch (err) {
      showError(`Erro ao carregar a lixeira: ${errorText(err)}`);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [page, typeFilter, showError]);

  useEffect(() => {
    load();
  }, [load]);

  // Página vazia depois de restaurar/excluir o último item dela: volta uma.
  useEffect(() => {
    if (!loading && items.length === 0 && page > 1) setPage((p) => p - 1);
  }, [loading, items.length, page]);

  const act = async (item, kind) => {
    const name = describe(item);
    const typeLabel = TYPES[item.type]?.label.toLowerCase() || 'item';
    const ok = await confirm(
      kind === 'restore'
        ? {
            title: `Restaurar ${typeLabel}?`,
            message: `"${name}" volta a aparecer no sistema.`,
            confirmLabel: 'Restaurar',
            tone: 'primary',
          }
        : {
            title: `Excluir ${typeLabel} para sempre?`,
            message: `"${name}" será apagado de vez. Esta ação não pode ser desfeita.`,
            confirmLabel: 'Excluir para sempre',
          }
    );
    if (!ok) return;
    const key = `${item.type}-${item.id}`;
    setBusyKey(key);
    try {
      if (kind === 'restore') {
        await restoreTrashItem(item.type, item.id);
        showSuccess(`${TYPES[item.type]?.label || 'Item'} restaurado.`);
      } else {
        await permanentlyDeleteTrashItem(item.type, item.id);
        showSuccess(`${TYPES[item.type]?.label || 'Item'} excluído permanentemente.`);
      }
      await load();
    } catch (err) {
      showError(
        `Erro ao ${kind === 'restore' ? 'restaurar' : 'excluir'} o item: ${errorText(err)}`
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl">
      {confirmDialog}
      <PageHeader
        title="Lixeira"
        icon={FaTrashAlt}
        description="Jogadores, placares e torneios excluídos ficam aqui até serem restaurados ou apagados de vez."
        actions={
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <span className="sr-only sm:not-sr-only">Tipo</span>
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-11 rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm text-slate-100 focus:border-lime-500 focus:outline-none focus:ring-2 focus:ring-lime-500"
              aria-label="Filtrar por tipo"
            >
              <option value="">Todos os tipos</option>
              <option value="player">Jogadores</option>
              <option value="score">Placares</option>
              <option value="tournament">Torneios</option>
            </select>
          </label>
        }
      />

      <section className="rounded-2xl border border-slate-700 bg-slate-800/60">
        {loading ? (
          <div className="py-16">
            <LoadingSpinner message="Carregando a lixeira..." />
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <FaTrashAlt className="mx-auto mb-3 h-10 w-10 text-slate-600" aria-hidden="true" />
            <p className="font-semibold text-slate-200">
              {typeFilter ? 'Nenhum item deste tipo na lixeira.' : 'A lixeira está vazia.'}
            </p>
            <p className="mt-1 text-sm text-slate-400">Itens excluídos aparecem aqui.</p>
          </div>
        ) : (
          <ul
            className="list-none pl-0 space-y-0 divide-y divide-slate-700"
            aria-label="Itens na lixeira"
          >
            {items.map((item) => {
              const type = TYPES[item.type] || { label: item.type, badge: 'text-slate-300' };
              const key = `${item.type}-${item.id}`;
              const busy = busyKey === key;
              return (
                <li
                  key={key}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${type.badge}`}
                      >
                        {type.label}
                      </span>
                      <span className="break-words font-medium text-slate-100">
                        {describe(item)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      Excluído em {formatDateTimeReadable(item.deleted_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => act(item, 'restore')}
                      disabled={busy}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-green-600/60 px-3 text-sm font-medium text-green-300 hover:bg-green-600/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-400 disabled:opacity-50 sm:flex-none"
                    >
                      <FaUndo aria-hidden="true" /> Restaurar
                    </button>
                    <button
                      type="button"
                      onClick={() => act(item, 'delete')}
                      disabled={busy}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-red-600/60 px-3 text-sm font-medium text-red-300 hover:bg-red-600/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:opacity-50 sm:flex-none"
                    >
                      <FaTrashAlt aria-hidden="true" /> Excluir
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {totalPages > 1 && (
          <nav
            className="flex items-center justify-between gap-3 border-t border-slate-700 px-4 py-3 text-sm text-slate-300 sm:px-6"
            aria-label="Paginação da lixeira"
          >
            <span>
              Página {page} de {totalPages} · {totalItems} itens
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
                disabled={page === totalPages || loading}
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

export default TrashPage;
