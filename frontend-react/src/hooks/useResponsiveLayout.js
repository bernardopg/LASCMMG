import { useCallback, useEffect, useState } from 'react';

// Below this width the sidebar becomes an off-canvas drawer (Tailwind `lg`).
const MOBILE_QUERY = '(max-width: 1023.98px)';

const readCollapsed = () => {
  try {
    return JSON.parse(localStorage.getItem('sidebar-collapsed')) === true;
  } catch {
    return false;
  }
};

const matchesMobile = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(MOBILE_QUERY).matches
    : false;

/**
 * Custom hook for responsive layout management
 */
const useResponsiveLayout = () => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(readCollapsed);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(matchesMobile);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const mql = window.matchMedia(MOBILE_QUERY);
    const onChange = (e) => {
      setIsMobile(e.matches);
      if (!e.matches) setIsMobileSidebarOpen(false);
    };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  // Persist sidebar state
  useEffect(() => {
    try {
      localStorage.setItem('sidebar-collapsed', JSON.stringify(isSidebarCollapsed));
    } catch {
      // Storage unavailable (private mode): keep the state in memory only.
    }
  }, [isSidebarCollapsed]);

  // Lock page scroll while the drawer is open.
  useEffect(() => {
    if (!isMobile || !isMobileSidebarOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isMobile, isMobileSidebarOpen]);

  const toggleSidebarCollapse = useCallback(() => setIsSidebarCollapsed((prev) => !prev), []);
  const toggleMobileSidebar = useCallback(() => setIsMobileSidebarOpen((prev) => !prev), []);
  const closeMobileSidebar = useCallback(() => setIsMobileSidebarOpen(false), []);

  return {
    isSidebarCollapsed,
    isMobileSidebarOpen,
    isMobile,
    toggleSidebarCollapse,
    toggleMobileSidebar,
    closeMobileSidebar,
  };
};

export default useResponsiveLayout;
