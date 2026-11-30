import React, { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { BottomNav } from './BottomNav';
import { ConnectionProvider } from '@/context/ConnectionContext';
import { cn } from '@/utils/cn';

export const AppShell: React.FC = () => {
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const location = useLocation();

  // Check if current location is one of the secondary items in "More"
  const isMoreRoute = ['/classroom', '/history', '/settings', '/status', '/components-preview'].some(
    (path) => location.pathname.startsWith(path)
  );

  return (
    <ConnectionProvider>
      <div className="flex h-screen w-full bg-surface text-content overflow-hidden font-sans">
        {/* Desktop Sidebar (hidden on <1024px) */}
        <div className="hidden lg:flex h-full shrink-0">
          <Sidebar />
        </div>

        {/* Mobile Drawer Backdrop & Drawer (<1024px) */}
        {isMobileDrawerOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden bg-black/60 backdrop-blur-sm transition-opacity animate-in fade-in-0 duration-subtle"
            onClick={() => setIsMobileDrawerOpen(false)}
            aria-hidden="true"
          />
        )}

        <div
          className={cn(
            'fixed inset-y-0 left-0 z-50 lg:hidden transform transition-transform duration-subtle ease-in-out',
            isMobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
          )}
        >
          <Sidebar onCloseMobile={() => setIsMobileDrawerOpen(false)} />
        </div>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
          {/* Topbar */}
          <Topbar onOpenMobileMenu={() => setIsMobileDrawerOpen(true)} />

          {/* Page View Container (Page padding: 24px desktop / 16px mobile) */}
          <main
            id="main-content"
            tabIndex={-1}
            className="flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-6 pb-20 lg:pb-6 max-w-full focus:outline-none"
          >
            <div className="mx-auto max-w-7xl">
              <Outlet />
            </div>
          </main>

          {/* Mobile Bottom Navigation (<1024px) */}
          <BottomNav
            onOpenMore={() => setIsMobileDrawerOpen((prev) => !prev)}
            isMoreActive={isMoreRoute && !isMobileDrawerOpen}
          />
        </div>
      </div>
    </ConnectionProvider>
  );
};

export default AppShell;

