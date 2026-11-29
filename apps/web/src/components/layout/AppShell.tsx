import { useState } from 'react';
import { Outlet, useMatches } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

export const AppShell = () => {
  const matches = useMatches();
  const title = [...matches].reverse().map((m) => (m.handle as { title?: string } | undefined)?.title).find(Boolean) ?? 'LabelFlow';
  const [mobileNav, setMobileNav] = useState(false);
  return (
    <div className="flex h-full p-0 lg:p-4">
      <div className="flex h-full w-full overflow-hidden border-line bg-base/90 lg:rounded-[22px] lg:border lg:shadow-[0_30px_80px_rgba(0,0,0,0.55)]">
        <div className="hidden lg:block">
          <Sidebar />
        </div>
        {mobileNav && (
          <div className="fixed inset-0 z-50 flex lg:hidden" onClick={() => setMobileNav(false)}>
            <div className="h-full bg-base" onClick={(e) => e.stopPropagation()}>
              <Sidebar onNavigate={() => setMobileNav(false)} />
            </div>
            <div className="flex-1 bg-black/60" />
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar title={title} onMenu={() => setMobileNav(true)} />
          <main className="min-h-0 flex-1 overflow-y-auto px-5 pb-10 lg:px-8">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
};
