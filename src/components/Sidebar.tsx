import { useEffect } from 'react';
import {
  Clock,
  LayoutDashboard,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Settings,
  User,
  X,
} from 'lucide-react';
import { getLocalizedStrings } from '../services/languageService';
import { LanguageOption, PageId } from '../types/sonora';

export interface NavItem {
  id: PageId;
  label: string;
  icon: typeof LayoutDashboard;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'live-radar', label: 'Live Radar', icon: Radar },
  { id: 'sound-timeline', label: 'Environmental Memory', icon: Clock },
  { id: 'ask-sonora', label: 'Ask SONORA', icon: MessageSquareText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  language?: LanguageOption;
}

function SonoraLogoMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="8"
        stroke="currentColor"
        strokeWidth="1.5"
        opacity="0.35"
      />
      <path
        d="M8 16V16M12 11.5V20.5M16 8V24M20 11.5V20.5M24 14V18"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Sidebar({
  activePage,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  language = 'English',
}: SidebarProps) {
  const strings = getLocalizedStrings(language);
  const handleSelect = (id: PageId) => {
    onNavigate(id);
    onCloseMobile();
  };

  const sidebarContent = (isDrawer: boolean) => {
    const isCollapsed = !isDrawer && collapsed;

    return (
      <div
        className="flex flex-col h-full justify-between border-r select-none"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div>
          {/* Brand Header */}
          <div
            className="flex items-center justify-between gap-2 px-4 py-4 border-b min-h-[64px]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div style={{ color: 'var(--accent-primary)' }}>
                <SonoraLogoMark />
              </div>
              {!isCollapsed && (
                <div className="min-w-0">
                  <p
                    className="text-base font-bold tracking-tight leading-tight"
                    style={{
                      color: 'var(--text-primary)',
                      fontFamily: 'var(--font-display)',
                    }}
                  >
                    SONORA
                  </p>
                  <p
                    className="text-[11px] leading-tight truncate"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {strings.brandSubtitle}
                  </p>
                </div>
              )}
            </div>

            {isDrawer ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg border cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="hidden md:inline-flex lg:hidden p-1.5 rounded-lg border cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {collapsed ? (
                  <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            )}
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Primary navigation" className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              const localizedLabel = strings.nav[item.id] ?? item.label;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  title={isCollapsed ? localizedLabel : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    isCollapsed ? 'justify-center' : 'justify-start'
                  }`}
                  style={{
                    backgroundColor: isActive
                      ? 'var(--accent-primary-soft)'
                      : 'transparent',
                    color: isActive
                      ? 'var(--accent-primary)'
                      : 'var(--text-secondary)',
                  }}
                >
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  {!isCollapsed && (
                    <span className="whitespace-nowrap truncate">
                      {localizedLabel}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Profile & Version */}
        <div
          className="p-4 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {isCollapsed ? (
            <div className="flex justify-center" title="Guest User · Demo Mode">
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center border"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <User className="w-4 h-4" aria-hidden="true" />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center border shrink-0"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <User className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p
                    className="text-sm font-medium truncate"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Guest User
                  </p>
                  <p
                    className="text-xs truncate"
                    style={{ color: 'var(--accent-secondary)' }}
                  >
                    Demo Mode
                  </p>
                </div>
              </div>
              <p
                className="text-[11px] font-mono-tabular pt-1"
                style={{ color: 'var(--text-muted)' }}
              >
                Prototype v1.0
              </p>
            </div>
          )}
        </div>
      </div>
    );
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseMobile();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      {/* Desktop & Tablet Sidebar */}
      <aside
        className={`hidden md:block shrink-0 transition-[width] duration-150 ${
          collapsed ? 'w-[76px]' : 'w-[250px]'
        }`}
        aria-label="Application sidebar"
      >
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
        >
          <div
            className="fixed inset-0 bg-black/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[260px] max-w-[85vw] h-full">
            {sidebarContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
