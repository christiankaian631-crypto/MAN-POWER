import { Check, Copy } from 'lucide-react';
import { ActiveWorkspaceTab } from '../types/schedule';

interface TopBarProps {
  activeTab: ActiveWorkspaceTab;
  onSelectTab: (tab: ActiveWorkspaceTab) => void;
  onCopyWhatsApp: () => void;
  copied: boolean;
}

const NAV_ITEMS: Array<{ id: ActiveWorkspaceTab; label: string }> = [
  { id: 'overview', label: 'Tabel & WA' },
  { id: 'divisions', label: 'Man Power Divisi' },
  { id: 'whatsapp', label: 'Fokus WA' },
  { id: 'timeline', label: 'Timeline Shift' },
  { id: 'import', label: 'Impor Teks' },
];

export function TopBar({
  activeTab,
  onSelectTab,
  onCopyWhatsApp,
  copied,
}: TopBarProps) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Brand Title */}
        <button
          type="button"
          onClick={() => onSelectTab('overview')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700"
        >
          Justus ShiftDesk
        </button>

        {/* Zone 2: Single-line navigation links */}
        <nav
          aria-label="Navigasi utama"
          className="hidden lg:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700 ${
                  isActive
                    ? 'text-teal-800 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-teal-700"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onCopyWhatsApp}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
              copied
                ? 'bg-emerald-700 text-white'
                : 'bg-teal-700 text-white hover:bg-teal-800'
            }`}
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>WA Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Salin Template WA</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Tablet/Mobile secondary nav row */}
      <nav
        aria-label="Navigasi seluler"
        className="flex lg:hidden items-center gap-3 overflow-x-auto border-t border-slate-100 px-4 py-2 text-xs font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`py-1 px-2.5 rounded whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-slate-100 text-teal-800 font-semibold'
                  : 'text-slate-600'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
