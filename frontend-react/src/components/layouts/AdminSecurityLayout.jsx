import { memo, useEffect, useRef } from 'react';
import { MdBlock, MdOutlineBugReport, MdOutlineSecurity } from 'react-icons/md';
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
  const navRef = useRef(null);

  // Em telas estreitas a aba ativa pode ficar fora da área visível.
  useEffect(() => {
    const active = navRef.current?.querySelector('[aria-current="page"]');
    active?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [pathname]);

  return (
    <nav
      ref={navRef}
      className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
      aria-label="Seções de segurança"
    >
      {securityMenuItems.map((item) => {
        const IconComponent = item.icon;
        const active = isActivePath(pathname, item.path);
        return (
          <Link
            key={item.path}
            to={item.path}
            title={item.description}
            aria-current={active ? 'page' : undefined}
            className={`shrink-0 inline-flex min-h-11 items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap border transition-colors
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
      <AdminSecurityTabs />

      <section className="min-w-0" aria-label="Conteúdo do painel de segurança">
        {children}
      </section>
    </div>
  );
};

AdminSecurityLayout.displayName = 'AdminSecurityLayout';

export default AdminSecurityLayout;
