import {
  BarChart2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Home,
  LayoutDashboard,
  LogOut,
  Settings,
  Shield,
  Trash2,
  Trophy,
  UserCog,
  Users,
  X,
  FileText,
  History,
} from 'lucide-react';
import { useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';

const NAV_ITEMS = [
  { label: 'Início', icon: Home, path: '/', end: true },
  { label: 'Torneios', icon: Trophy, path: '/tournaments' },
  { label: 'Jogadores', icon: Users, path: '/players' },
  { label: 'Placares', icon: Clock, path: '/scores' },
  { label: 'Estatísticas', icon: BarChart2, path: '/stats' },
];

const ADMIN_ITEMS = [
  { label: 'Painel', icon: LayoutDashboard, path: '/admin', end: true },
  { label: 'Torneios', icon: Trophy, path: '/admin/tournaments' },
  { label: 'Jogadores', icon: Users, path: '/admin/players' },
  { label: 'Agenda', icon: CalendarClock, path: '/admin/match-schedule' },
  { label: 'Relatórios', icon: FileText, path: '/admin/reports' },
  { label: 'Atividades', icon: History, path: '/admin/activity-log' },
  { label: 'Usuários', icon: UserCog, path: '/admin/users' },
  { label: 'Segurança', icon: Shield, path: '/admin/security' },
  { label: 'Lixeira', icon: Trash2, path: '/admin/trash' },
  { label: 'Configurações', icon: Settings, path: '/admin/settings' },
];

const SidebarLink = ({ item, collapsed, admin }) => (
  <li>
    <NavLink
      to={item.path}
      end={item.end}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 ${
          collapsed ? 'justify-center' : ''
        } ${
          isActive
            ? admin
              ? 'bg-amber-800/30 text-amber-400'
              : 'bg-green-900/50 text-white'
            : admin
              ? 'text-gray-400 hover:bg-amber-900/20 hover:text-amber-300'
              : 'text-gray-300 hover:bg-green-900/30 hover:text-white'
        }`
      }
    >
      <item.icon className="shrink-0 w-5 h-5" aria-hidden="true" />
      {collapsed ? (
        <span className="sr-only">{item.label}</span>
      ) : (
        <span className="truncate">{item.label}</span>
      )}
    </NavLink>
  </li>
);

/**
 * Main Sidebar Navigation Component.
 *
 * From `lg` up it sits in the page flow and can be collapsed to icons.
 * Below `lg` it is an off-canvas drawer opened from the header.
 */
const Sidebar = ({
  isCollapsed = false,
  isMobileOpen = false,
  isMobile = false,
  onMobileClose,
  toggleSidebarCollapse,
}) => {
  const location = useLocation();
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const userLabel = currentUser?.name || currentUser?.username || 'Visitante';
  const isAdmin = currentUser?.role === 'admin';
  const userRole = isAdmin ? 'Administrador' : currentUser ? 'Usuário' : '';
  const collapsed = !isMobile && isCollapsed;

  // Close the drawer after navigating.
  useEffect(() => {
    if (isMobile) onMobileClose?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // Close the drawer with Escape.
  useEffect(() => {
    if (!isMobile || !isMobileOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && onMobileClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMobile, isMobileOpen, onMobileClose]);

  const positionClasses = isMobile
    ? `fixed inset-y-0 left-0 z-modal w-72 max-w-[85vw] shadow-2xl transform transition-transform duration-300 ${
        isMobileOpen ? 'translate-x-0' : '-translate-x-full invisible'
      }`
    : `sticky top-16 h-[calc(100vh-4rem)] shrink-0 z-sidebar transition-[width] duration-300 ${
        collapsed ? 'w-16' : 'w-64'
      }`;

  return (
    <aside
      id="app-sidebar"
      className={`bg-slate-900 border-r border-slate-800/80 ${positionClasses}`}
      aria-label="Menu lateral"
    >
      <div className="relative flex flex-col h-full">
        {isMobile ? (
          <div className="flex items-center justify-between h-16 px-4 border-b border-slate-800">
            <span className="text-lg font-semibold text-white">LASCMMG</span>
            <button
              type="button"
              onClick={onMobileClose}
              className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-lime-500"
              aria-label="Fechar menu"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={toggleSidebarCollapse}
            className="absolute right-0 top-3 translate-x-1/2 z-10 bg-slate-800 p-1.5 rounded-full
                       border border-slate-700 text-slate-400 hover:text-lime-400 transition-colors
                       focus:outline-none focus:ring-2 focus:ring-lime-500 focus:ring-offset-2
                       focus:ring-offset-slate-900"
            aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}

        <nav className="flex-1 py-4 overflow-y-auto overflow-x-hidden custom-scrollbar">
          <ul className="space-y-1 px-2">
            {NAV_ITEMS.map((item) => (
              <SidebarLink key={item.path} item={item} collapsed={collapsed} />
            ))}
          </ul>

          {isAdmin && (
            <>
              <div className={`${collapsed ? 'mx-3' : 'mx-4'} my-3 h-px bg-slate-800`} />
              {!collapsed && (
                <p className="px-5 mb-1 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Admin
                </p>
              )}
              <ul className="space-y-1 px-2">
                {ADMIN_ITEMS.map((item) => (
                  <SidebarLink key={item.path} item={item} collapsed={collapsed} admin />
                ))}
              </ul>
            </>
          )}
        </nav>

        <div
          className={`border-t border-slate-800 py-3 px-3 flex items-center ${
            collapsed ? 'flex-col gap-2' : 'gap-3'
          }`}
        >
          <div
            className="w-8 h-8 shrink-0 rounded-full bg-green-800 flex items-center justify-center text-sm font-semibold text-white"
            title={collapsed ? userLabel : undefined}
          >
            {userLabel.charAt(0).toUpperCase()}
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-300 truncate">{userLabel}</p>
              <p className="text-xs text-gray-500 truncate">{userRole}</p>
            </div>
          )}
          <button
            type="button"
            onClick={() => logout(navigate)}
            title="Sair"
            className="shrink-0 p-2 rounded-lg text-gray-400 hover:text-red-400 hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            <LogOut className="w-5 h-5" aria-hidden="true" />
            <span className="sr-only">Sair</span>
          </button>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
