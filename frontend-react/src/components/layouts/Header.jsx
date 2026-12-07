import { Menu, X } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NotificationBell } from '../ui/feedback';
import { TournamentSelector } from '../ui/forms';

// Main navigation items. On screens below `lg` they live in the sidebar
// drawer, opened by the menu button.
export const NAV_ITEMS = [
  { label: 'Início', path: '/', end: true },
  { label: 'Torneios', path: '/tournaments' },
  { label: 'Jogadores', path: '/players' },
  { label: 'Placares', path: '/scores' },
  { label: 'Estatísticas', path: '/stats' },
];

/**
 * Main Application Header Component
 */
const Header = ({ isMobile = false, isMobileSidebarOpen = false, toggleMobileSidebar }) => {
  const { currentUser } = useAuth();
  const userLabel = currentUser?.name || currentUser?.username || 'Usuário';

  return (
    <header className="bg-slate-900/90 backdrop-blur-sm sticky top-0 z-header border-b border-slate-800/80">
      <div className="flex items-center gap-3 h-16 px-4 sm:px-6">
        {/* Menu button (drawer) */}
        {isMobile && (
          <button
            type="button"
            className="-ml-1 p-2 rounded-lg text-gray-300 hover:text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-lime-500"
            onClick={toggleMobileSidebar}
            aria-label={isMobileSidebarOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={isMobileSidebarOpen}
            aria-controls="app-sidebar"
          >
            {isMobileSidebarOpen ? (
              <X className="h-6 w-6" aria-hidden="true" />
            ) : (
              <Menu className="h-6 w-6" aria-hidden="true" />
            )}
          </button>
        )}

        {/* Logo and Brand */}
        <Link to="/" className="flex items-center shrink-0" aria-label="LASCMMG, página inicial">
          <div className="w-8 h-8 bg-slate-800 rounded-lg flex items-center justify-center border border-slate-700 sm:mr-3">
            <span className="text-sm font-bold text-lime-400">L</span>
          </div>
          <span className="hidden sm:inline text-lg font-semibold text-white">LASCMMG</span>
        </Link>

        {/* Desktop Navigation */}
        {!isMobile && (
          <nav className="flex items-center gap-1 ml-4" aria-label="Navegação principal">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                className={({ isActive }) =>
                  `px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
                    isActive
                      ? 'bg-green-900/50 text-white'
                      : 'text-gray-300 hover:bg-green-900/30 hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        )}

        {/* Right Section: Tournament Selector and User Controls */}
        <div className="flex items-center gap-2 sm:gap-3 ml-auto min-w-0">
          <div className="min-w-0 w-36 sm:w-56 xl:w-72">
            <TournamentSelector />
          </div>
          <NotificationBell />
          <Link
            to="/profile"
            className="shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-lime-500"
            aria-label="Perfil do usuário"
            title={userLabel}
          >
            <div className="w-8 h-8 rounded-full bg-green-800 flex items-center justify-center text-sm font-semibold text-white">
              {userLabel.charAt(0).toUpperCase()}
            </div>
          </Link>
        </div>
      </div>
    </header>
  );
};

export default Header;
