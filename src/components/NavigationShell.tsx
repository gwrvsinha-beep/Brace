import {
  Activity,
  Dumbbell,
  Home,
  MessageSquare,
  User,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { TabId } from '../types/brace';

interface NavItem {
  id: TabId;
  label: string;
  Icon: ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'workouts', label: 'Workouts', Icon: Dumbbell },
  { id: 'atlas', label: 'Atlas', Icon: MessageSquare },
  { id: 'progress', label: 'Progress', Icon: Activity },
  { id: 'profile', label: 'Profile', Icon: User },
];

interface NavigationShellProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  hideMobileTabBar?: boolean;
}

export function NavigationShell({
  activeTab,
  onSelectTab,
  hideMobileTabBar = false,
}: NavigationShellProps) {
  return (
    <>
      {/* Desktop Left Navigation Rail */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-white/5 bg-[#0B0B0B] px-4 py-8 justify-between"
      >
        <div>
          <div className="px-2 mb-7">
            <img
              src="/assets/aistudio/brace-logo-on-black_d711ea4a.png"
              alt="BRACE"
              className="h-9 w-auto object-contain object-left select-none brightness-[0.92] contrast-[1.35] mix-blend-lighten"
            />
          </div>
          <nav className="flex flex-col gap-1.5">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-h-[44px] w-full flex items-center gap-3 px-3.5 rounded-2xl text-sm font-medium transition-colors duration-75 whitespace-nowrap ${
                    isActive
                      ? 'bg-[#1C1B1A] text-white'
                      : 'text-[#8A8886] hover:text-white hover:bg-[#1C1B1A]/50'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 ${isActive ? 'text-white' : 'text-[#8A8886]'}`}
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="px-3 text-xs text-[#8A8886]">
          <p>100% Free</p>
          <p className="mt-0.5">Local Device Storage</p>
        </div>
      </aside>

      {/* Mobile Fixed Bottom Tab Bar (under 15% of 844px mobile viewport height) */}
      {!hideMobileTabBar && (
        <nav
          aria-label="Bottom tabs"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B0B0B]/95 backdrop-blur-md border-t border-white/10"
        >
        <div className="grid grid-cols-5 items-center h-16 max-w-lg mx-auto px-1">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors ${
                  isActive ? 'text-white' : 'text-[#8A8886] hover:text-white/80'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span className="text-[11px] font-medium leading-none">{label}</span>
              </button>
            );
          })}
        </div>
        </nav>
      )}
    </>
  );
}
