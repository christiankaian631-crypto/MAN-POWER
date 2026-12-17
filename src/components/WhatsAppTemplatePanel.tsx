import { useState } from 'react';
import { Check, Copy, Eye, FileText } from 'lucide-react';
import {
  OutletConfig,
  OutletId,
  ScheduleData,
  WaFormatOptions,
  WaTemplateStyle,
} from '../types/schedule';
import {
  generateMultiOutletWhatsAppText,
  generateWhatsAppText,
} from '../utils/scheduleDefaults';

interface WhatsAppTemplatePanelProps {
  schedule: ScheduleData;
  selectedDateKey: string;
  outletConfigs: Record<OutletId, OutletConfig>;
  schedulesMap: Record<string, ScheduleData>;
  options: WaFormatOptions;
  onChangeOptions: (next: WaFormatOptions) => void;
  onCopySuccess?: () => void;
}

const STYLE_OPTIONS: Array<{ id: WaTemplateStyle; label: string }> = [
  { id: 'standard', label: 'Standar WA' },
  { id: 'detailed', label: 'Lengkap' },
  { id: 'compact', label: 'Ringkas' },
];

export function WhatsAppTemplatePanel({
  schedule,
  selectedDateKey,
  outletConfigs,
  schedulesMap,
  options,
  onChangeOptions,
  onCopySuccess,
}: WhatsAppTemplatePanelProps) {
  const [previewMode, setPreviewMode] = useState<'raw' | 'chat'>('raw');
  const [localCopied, setLocalCopied] = useState(false);

  const waText =
    options.scope === 'all'
      ? generateMultiOutletWhatsAppText(
          selectedDateKey,
          outletConfigs,
          schedulesMap,
          options
        )
      : generateWhatsAppText(schedule, options);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(waText);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = waText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setLocalCopied(true);
    onCopySuccess?.();
    setTimeout(() => setLocalCopied(false), 2000);
  };

  return (
    <section
      aria-label="Template Copy WhatsApp"
      className="no-print border border-slate-200 bg-white rounded-lg overflow-hidden flex flex-col"
    >
      {/* Header */}
      <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Template WA Copy
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {options.scope === 'all'
              ? 'Laporan gabungan seluruh outlet'
              : `Laporan outlet ${schedule.outlet}`}
          </p>
        </div>

        {/* Raw vs Chat Preview Switch */}
        <div
          role="tablist"
          aria-label="Mode tampilan WA"
          className="inline-flex items-center rounded-md bg-slate-100 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={previewMode === 'raw'}
            onClick={() => setPreviewMode('raw')}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              previewMode === 'raw'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Teks WA</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={previewMode === 'chat'}
            onClick={() => setPreviewMode('chat')}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              previewMode === 'chat'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pratinjau</span>
          </button>
        </div>
      </div>

      {/* Format & Scope Controls */}
      <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3 space-y-3">
        {/* Cakupan Laporan WA: Per Outlet vs Seluruh Outlet */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">
            Cakupan WA
          </span>
          <div className="inline-flex items-center rounded-md bg-slate-200/70 p-0.5">
            <button
              type="button"
              onClick={() => onChangeOptions({ ...options, scope: 'single' })}
              className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                options.scope === 'single'
                  ? 'bg-white text-teal-800 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Per Outlet
            </button>
            <button
              type="button"
              onClick={() => onChangeOptions({ ...options, scope: 'all' })}
              className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                options.scope === 'all'
                  ? 'bg-white text-teal-800 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Seluruh Outlet
            </button>
          </div>
        </div>

        {/* Gaya Format */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">Gaya Format</span>
          <div className="inline-flex items-center rounded-md bg-slate-200/70 p-0.5">
            {STYLE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeOptions({ ...options, style: opt.id })}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  options.style === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-700">
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={options.includeStaffNames}
              onChange={(e) =>
                onChangeOptions({
                  ...options,
                  includeStaffNames: e.target.checked,
                })
              }
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            <span>Nama Staff</span>
          </label>

          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={options.includeEndTime}
              onChange={(e) =>
                onChangeOptions({
                  ...options,
                  includeEndTime: e.target.checked,
                })
              }
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            <span>Jam Pulang</span>
          </label>

          {(options.style !== 'compact' || options.scope === 'all') && (
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={options.includeRoleSummary}
                onChange={(e) =>
                  onChangeOptions({
                    ...options,
                    includeRoleSummary: e.target.checked,
                  })
                }
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              <span>Rekap Divisi</span>
            </label>
          )}

          {options.scope === 'all' && (
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={options.includeUnscheduledOutlets}
                onChange={(e) =>
                  onChangeOptions({
                    ...options,
                    includeUnscheduledOutlets: e.target.checked,
                  })
                }
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              <span>Sertakan Outlet Kosong</span>
            </label>
          )}
        </div>
      </div>

      {/* Preview Body */}
      <div className="p-5 flex-1">
        {previewMode === 'raw' ? (
          <pre className="w-full max-h-[520px] overflow-auto rounded-md border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap select-all">
            {waText}
          </pre>
        ) : (
          <div className="max-h-[520px] overflow-auto rounded-md border border-slate-200 bg-[#EFEAE2] p-4">
            <div className="max-w-md rounded-lg bg-[#D9FDD3] px-3.5 py-2.5 text-[13px] leading-relaxed text-slate-900 shadow-xs border border-emerald-200/60">
              {waText.split('\n').map((line, idx) => (
                <div key={idx} className={line === '' ? 'h-3' : ''}>
                  {renderWhatsAppLine(line)}
                </div>
              ))}
              <div className="mt-1.5 text-right font-mono text-[10px] text-slate-500">
                Siap kirim ke grup
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Sticky Footer Action */}
      <div className="border-t border-slate-200 px-5 py-3.5 bg-slate-50/60 flex items-center justify-between gap-3">
        <span className="font-mono tabular-nums text-xs text-slate-500">
          {waText.split('\n').length} baris · {waText.length} karakter
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            localCopied
              ? 'bg-emerald-700 text-white'
              : 'bg-teal-700 text-white hover:bg-teal-800'
          }`}
        >
          {localCopied ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Berhasil Disalin</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Salin Teks WA</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}

function renderWhatsAppLine(line: string) {
  if (!line) return null;
  const parts = line.split(/(\*[^*]+\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <strong key={i} className="font-bold text-slate-950">
          {part.slice(1, -1)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}
