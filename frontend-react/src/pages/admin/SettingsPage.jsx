import { useCallback, useEffect, useState } from 'react';
import { FaCog, FaDatabase, FaDownload, FaShieldAlt, FaTrash, FaUndo } from 'react-icons/fa';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/ui/page/PageHeader';
import { useMessage } from '../../context/MessageContext';
import { useConfirm } from '../../components/ui/feedback/ConfirmDialog';
import { createBackup, deleteBackup, getBackups, restoreBackup } from '../../services/api';

const buttonBase =
  'inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-900 disabled:opacity-50 disabled:cursor-not-allowed';

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
};

/**
 * Configurações do sistema: backups do banco e atalhos de segurança.
 */
const SettingsPage = () => {
  const { showSuccess, showError } = useMessage();
  const [confirm, confirmDialog] = useConfirm();
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);

  const loadBackups = useCallback(async () => {
    try {
      const data = await getBackups();
      setBackups(Array.isArray(data.backups) ? data.backups : []);
    } catch (err) {
      showError(err.response?.data?.message || 'Erro ao listar backups.');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    loadBackups();
  }, [loadBackups]);

  const run = async (key, action, successMessage) => {
    setBusy(key);
    try {
      await action();
      showSuccess(successMessage);
      await loadBackups();
    } catch (err) {
      showError(err.response?.data?.message || 'A operação falhou.');
    } finally {
      setBusy(null);
    }
  };

  const handleCreate = () => run('create', createBackup, 'Backup criado.');

  const handleRestore = async (fileName) => {
    const ok = await confirm({
      title: 'Restaurar este backup?',
      message: `Os dados atuais serão substituídos pelos de ${fileName}.`,
      confirmLabel: 'Restaurar',
    });
    if (ok) run(`restore:${fileName}`, () => restoreBackup(fileName), 'Backup restaurado.');
  };

  const handleDelete = async (fileName) => {
    const ok = await confirm({
      title: 'Excluir este backup?',
      message: `${fileName} será apagado. Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir',
    });
    if (ok) run(`delete:${fileName}`, () => deleteBackup(fileName), 'Backup excluído.');
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      {confirmDialog}
      <PageHeader title="Configurações" icon={FaCog} />

      <section className="bg-slate-800 rounded-xl border border-slate-700 p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between mb-4">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-100">
              <FaDatabase className="text-lime-400" aria-hidden="true" /> Backups do banco
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Cópias do banco SQLite. Restaurar substitui todos os dados atuais.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCreate}
            disabled={busy !== null}
            className={`${buttonBase} shrink-0 bg-lime-600 hover:bg-lime-700 text-white focus:ring-lime-500`}
          >
            <FaDownload aria-hidden="true" /> {busy === 'create' ? 'Criando...' : 'Criar backup'}
          </button>
        </div>

        {loading ? (
          <p className="text-slate-400 text-sm py-6 text-center">Carregando backups...</p>
        ) : backups.length === 0 ? (
          <p className="text-slate-400 text-sm py-6 text-center">Nenhum backup ainda.</p>
        ) : (
          <ul className="divide-y divide-slate-700">
            {backups.map((backup) => (
              <li
                key={backup.fileName}
                className="py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-mono text-sm text-slate-100 break-all">{backup.fileName}</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {formatDateTime(backup.created)} · {backup.sizeFormatted || '—'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRestore(backup.fileName)}
                    disabled={busy !== null}
                    className={`${buttonBase} border border-amber-500 text-amber-400 hover:bg-amber-500/10 focus:ring-amber-500`}
                  >
                    <FaUndo aria-hidden="true" />
                    {busy === `restore:${backup.fileName}` ? 'Restaurando...' : 'Restaurar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(backup.fileName)}
                    disabled={busy !== null}
                    className={`${buttonBase} border border-red-500 text-red-400 hover:bg-red-500/10 focus:ring-red-500`}
                  >
                    <FaTrash aria-hidden="true" />
                    {busy === `delete:${backup.fileName}` ? 'Excluindo...' : 'Excluir'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bg-slate-800 rounded-xl border border-slate-700 p-4 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-100">
          <FaShieldAlt className="text-lime-400" aria-hidden="true" /> Segurança
        </h2>
        <p className="text-sm text-slate-400 mt-1 mb-4">
          Honeypots, IPs bloqueados e análise de ameaças ficam no painel de segurança.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/security"
            className={`${buttonBase} border border-slate-500 text-slate-200 hover:border-lime-500 hover:text-lime-400 focus:ring-lime-500`}
          >
            Painel de segurança
          </Link>
          <Link
            to="/admin/security/honeypots"
            className={`${buttonBase} border border-slate-500 text-slate-200 hover:border-lime-500 hover:text-lime-400 focus:ring-lime-500`}
          >
            Configurar honeypots
          </Link>
          <Link
            to="/admin/users"
            className={`${buttonBase} border border-slate-500 text-slate-200 hover:border-lime-500 hover:text-lime-400 focus:ring-lime-500`}
          >
            Administradores
          </Link>
        </div>
      </section>
    </div>
  );
};

export default SettingsPage;
