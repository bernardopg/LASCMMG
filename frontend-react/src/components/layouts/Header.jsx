import { Menu, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NotificationBell } from '../ui/feedback';
import { TournamentSelector } from '../ui/forms';

// Itens da navegação principal. Ficam na barra lateral: fixa a partir de
// `lg` e, abaixo disso, na gaveta aberta pelo botão de menu.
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
      <div className="flex items-center gap-2 h-16 px-3 sm:gap-3 sm:px-6">
        {/* Menu button (drawer) */}
        {isMobile && (
          <button
            type="button"
            className="-ml-1 flex h-11 w-11 items-center justify-center rounded-lg text-gray-300 hover:text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-lime-500"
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

        {/* Right Section: Tournament Selector and User Controls */}
        <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-1 sm:gap-3">
          <div className="min-w-0 flex-1 max-w-[18rem]">
            <TournamentSelector />
          </div>
          <NotificationBell />
          <Link
            to="/profile"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full focus:outline-none focus:ring-2 focus:ring-lime-500"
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
