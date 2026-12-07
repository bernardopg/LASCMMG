import { ErrorMessage, Field, Form, Formik } from 'formik';
import { useCallback, useEffect, useState } from 'react';
import { FaBan, FaLockOpen, FaSyncAlt } from 'react-icons/fa';
import { useConfirm } from '../../../components/ui/feedback/ConfirmDialog';
import PageHeader from '../../../components/ui/page/PageHeader';
import * as Yup from 'yup';
import { useMessage } from '../../../context/MessageContext';
import { blockIpManually, getBlockedIps, unblockIp } from '../../../services/api';

const errorText = (err) => err.response?.data?.message || err.message || 'Erro desconhecido';

const input =
  'mt-1 block min-h-11 w-full rounded-lg border border-slate-600 bg-slate-700 px-3 text-sm text-slate-100 placeholder-slate-400 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/40';

const SecurityBlockedIPs = () => {
  const [blockedIps, setBlockedIps] = useState([]);
  const [loading, setLoading] = useState(true);
  const { showError, showSuccess } = useMessage();
  const [confirm, confirmDialog] = useConfirm();

  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [limit] = useState(10);

  const fetchBlockedIps = useCallback(
    async (page = 1) => {
      setLoading(true);
      try {
        const data = await getBlockedIps({ page, limit });
        // A API devolve { ip, expiresAt, reason }; a tabela usa ip_address/blocked_until.
        const items = data.blockedIps || data.blocked_ips || data.items || [];
        setBlockedIps(
          items.map((item) => ({
            ...item,
            ip_address: item.ip_address || item.ip,
            blocked_until: item.blocked_until || item.expiresAt,
          }))
        );
        setTotalPages(data.totalPages || 1);
        setCurrentPage(data.currentPage || 1);
      } catch (err) {
        // Changed error to err
        showError(`Erro ao carregar IPs bloqueados: ${errorText(err)}`);
        setBlockedIps([]);
      } finally {
        setLoading(false);
      }
    },
    [limit, showError] // Corrigido
  );

  useEffect(() => {
    fetchBlockedIps(currentPage);
  }, [fetchBlockedIps, currentPage]);

  const handleUnblock = async (ipAddress) => {
    const ok = await confirm({
      title: 'Desbloquear IP?',
      message: `O endereço ${ipAddress} volta a acessar o sistema.`,
      confirmLabel: 'Desbloquear',
      tone: 'primary',
    });
    if (!ok) return;
    try {
      await unblockIp(ipAddress);
      showSuccess(`IP ${ipAddress} desbloqueado.`);
      fetchBlockedIps(currentPage);
    } catch (err) {
      showError(`Erro ao desbloquear IP: ${errorText(err)}`);
    }
  };

  const manualBlockValidationSchema = Yup.object().shape({
    ip_address: Yup.string()
      .required('Endereço IP é obrigatório')
      .matches(/^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/, 'Formato de IP inválido (IPv4)'),
    duration_hours: Yup.number()
      .required('Duração é obrigatória')
      .min(1, 'Mínimo 1 hora')
      .integer('Deve ser um número inteiro'),
    reason: Yup.string()
      .required('Motivo é obrigatório')
      .min(5, 'Motivo muito curto')
      .max(255, 'Motivo muito longo'),
  });

  const handleManualBlock = async (values, { setSubmitting, resetForm }) => {
    try {
      // Nomes de campo esperados pela API.
      await blockIpManually({
        ipAddress: values.ip_address,
        durationHours: Number(values.duration_hours),
        reason: values.reason,
      });
      showSuccess(`IP ${values.ip_address} bloqueado.`);
      fetchBlockedIps(currentPage);
      resetForm();
    } catch (err) {
      // Changed error to err
      showError(`Erro ao bloquear IP: ${errorText(err)}`);
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleString('pt-BR');
  };

  return (
    <div className="space-y-6">
      {confirmDialog}
      <PageHeader
        title="IPs bloqueados"
        icon={FaBan}
        iconColor="text-red-400"
        description="Bloqueie um endereço manualmente ou libere um bloqueio automático dos honeypots."
        smallMargin
      />

      <section className="rounded-2xl border border-slate-700 bg-slate-800/70 p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-slate-100">Novo bloqueio</h2>
        <Formik
          initialValues={{ ip_address: '', duration_hours: 24, reason: '' }}
          validationSchema={manualBlockValidationSchema}
          onSubmit={handleManualBlock}
        >
          {({ isSubmitting, dirty, isValid }) => (
            <Form className="mt-4 grid gap-4 md:grid-cols-[1fr_9rem_1.5fr_auto] md:items-start">
              <div>
                <label htmlFor="ip_address" className="text-sm font-medium text-slate-300">
                  Endereço IP
                </label>
                <Field
                  type="text"
                  name="ip_address"
                  id="ip_address"
                  inputMode="decimal"
                  className={input}
                  placeholder="192.168.1.100"
                />
                <ErrorMessage
                  name="ip_address"
                  component="p"
                  className="mt-1 text-xs text-red-400"
                />
              </div>
              <div>
                <label htmlFor="duration_hours" className="text-sm font-medium text-slate-300">
                  Duração (horas)
                </label>
                <Field
                  type="number"
                  min="1"
                  name="duration_hours"
                  id="duration_hours"
                  className={input}
                />
                <ErrorMessage
                  name="duration_hours"
                  component="p"
                  className="mt-1 text-xs text-red-400"
                />
              </div>
              <div>
                <label htmlFor="reason" className="text-sm font-medium text-slate-300">
                  Motivo
                </label>
                <Field
                  type="text"
                  name="reason"
                  id="reason"
                  className={input}
                  placeholder="Atividade suspeita"
                />
                <ErrorMessage name="reason" component="p" className="mt-1 text-xs text-red-400" />
              </div>
              <button
                type="submit"
                disabled={isSubmitting || !dirty || !isValid}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:opacity-40 md:mt-6"
              >
                <FaBan aria-hidden="true" />
                {isSubmitting ? 'Bloqueando...' : 'Bloquear IP'}
              </button>
            </Form>
          )}
        </Formik>
      </section>

      <section className="rounded-2xl border border-slate-700 bg-slate-800/60">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 p-4 sm:px-6">
          <h2 className="text-lg font-semibold text-slate-100">Bloqueios ativos</h2>
          <button
            type="button"
            onClick={() => fetchBlockedIps(currentPage)}
            disabled={loading}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-600 px-3 text-sm text-slate-200 hover:border-lime-500 hover:text-lime-300 disabled:opacity-50"
          >
            <FaSyncAlt className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            Atualizar
          </button>
        </div>
        {loading ? (
          <p className="px-6 py-10 text-center text-sm text-slate-400">Carregando...</p>
        ) : blockedIps.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-slate-400">
            Nenhum IP bloqueado no momento.
          </p>
        ) : (
          <ul className="list-none pl-0 space-y-0 divide-y divide-slate-700">
            {blockedIps.map((ipInfo) => (
              <li
                key={ipInfo.ip_address}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div className="min-w-0">
                  <code className="break-all font-mono text-sm text-slate-100">
                    {ipInfo.ip_address}
                  </code>
                  <p className="mt-1 break-words text-xs text-slate-400">
                    {ipInfo.reason || 'Sem motivo informado'} · até{' '}
                    {formatDate(ipInfo.blocked_until)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleUnblock(ipInfo.ip_address)}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-green-600/60 px-3 text-sm font-medium text-green-300 hover:bg-green-600/15"
                >
                  <FaLockOpen aria-hidden="true" /> Desbloquear
                </button>
              </li>
            ))}
          </ul>
        )}
        {totalPages > 1 && (
          <nav
            className="flex items-center justify-between gap-3 border-t border-slate-700 px-4 py-3 text-sm text-slate-300 sm:px-6"
            aria-label="Paginação dos bloqueios"
          >
            <span>
              Página {currentPage} de {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => fetchBlockedIps(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1 || loading}
                className="min-h-11 rounded-lg border border-slate-600 px-3 hover:bg-slate-700 disabled:opacity-40"
              >
                Anterior
              </button>
              <button
                type="button"
                onClick={() => fetchBlockedIps(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages || loading}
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

export default SecurityBlockedIPs;
