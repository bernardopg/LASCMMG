import { memo } from 'react';
import {
  MdArrowBack,
  MdBlock,
  MdOutlineAnalytics,
  MdOutlineBugReport,
  MdOutlineSecurity,
} from 'react-icons/md';
import { Link, useLocation } from 'react-router-dom';

const securityMenuItems = [
  {
    name: 'Visão Geral',
    path: '/admin/security',
    icon: MdOutlineSecurity,
    description: 'Visão geral do painel de segurança',
  },
  {
    name: 'Honeypots',
    path: '/admin/security/honeypots',
    icon: MdOutlineBugReport,
    description: 'Gerenciar honeypots de segurança',
  },
  {
    name: 'Análise de Ameaças',
    path: '/admin/security/threat-analytics',
    icon: MdOutlineAnalytics,
    description: 'Análise e monitoramento de ameaças',
  },
  {
    name: 'IPs Bloqueados',
    path: '/admin/security/blocked-ips',
    icon: MdBlock,
    description: 'Gerenciar IPs bloqueados',
  },
];

const isActivePath = (pathname, path) =>
  path === '/admin/security' ? pathname === path : pathname.startsWith(path);

/**
 * Abas do painel de segurança. Rolam na horizontal em telas estreitas.
 */
const AdminSecurityTabs = memo(() => {
  const { pathname } = useLocation();

  return (
    <nav className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1" aria-label="Navegação de segurança">
      {securityMenuItems.map((item) => {
        const IconComponent = item.icon;
        const active = isActivePath(pathname, item.path);
        return (
          <Link
            key={item.path}
            to={item.path}
            title={item.description}
            aria-current={active ? 'page' : undefined}
            className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap border transition-colors
                        focus:outline-none focus:ring-2 focus:ring-amber-400
                        ${
                          active
                            ? 'bg-amber-600 text-white border-amber-500'
                            : 'text-slate-300 border-slate-700 hover:bg-slate-700 hover:text-white'
                        }`}
          >
            <IconComponent className="w-4 h-4" aria-hidden="true" />
            {item.name}
          </Link>
        );
      })}
    </nav>
  );
});

AdminSecurityTabs.displayName = 'AdminSecurityTabs';

const AdminSecurityLayout = ({ children }) => {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Administração de Segurança</h1>
          <p className="text-sm text-slate-400 mt-1">
            Gerencie configurações de segurança, monitore ameaças e configure proteções
          </p>
        </div>
        <Link
          to="/admin"
          className="shrink-0 inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white"
        >
          <MdArrowBack className="w-4 h-4" aria-hidden="true" />
          Voltar ao Admin
        </Link>
      </div>

      <AdminSecurityTabs />

      <section className="min-w-0" aria-label="Conteúdo do painel de segurança">
        {children}
      </section>
    </div>
  );
};

AdminSecurityLayout.displayName = 'AdminSecurityLayout';

export default AdminSecurityLayout;
