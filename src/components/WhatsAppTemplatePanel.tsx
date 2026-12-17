import { useState } from 'react';
import { Calendar, Check, Copy, Eye, FileText } from 'lucide-react';
import {
  OutletConfig,
  OutletId,
  ScheduleData,
  WaFormatOptions,
  WaTemplateStyle,
} from '../types/schedule';
import {
  computeScheduleMetrics,
  formatDateKeyToLabel,
  generateMultiOutletWhatsAppText,
  generateOutletAllDatesWhatsAppText,
  generateWhatsAppText,
  getOutletSchedulesAcrossDates,
  makeScheduleId,
} from '../utils/scheduleDefaults';

interface WhatsAppTemplatePanelProps {
  schedule: ScheduleData;
  activeOutletConfig: OutletConfig;
  selectedDateKey: string;
  onChangeDateKey: (dateKey: string) => void;
  outletConfigs: Record<OutletId, OutletConfig>;
  schedulesMap: Record<string, ScheduleData>;
  draftScheduleIds: Set<string>;
  options: WaFormatOptions;
  onChangeOptions: (next: WaFormatOptions) => void;
  onCopySuccess?: () => void;
}

const STYLE_OPTIONS: Array<{ id: WaTemplateStyle; label: string }> = [
  { id: 'standard', label: 'Standar WA' },
  { id: 'detailed', label: 'Lengkap' },
  { id: 'compact', label: 'Ringkas' },
];

async function copyTextToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  }
}

export function WhatsAppTemplatePanel({
  schedule,
  activeOutletConfig,
  selectedDateKey,
  onChangeDateKey,
  outletConfigs,
  schedulesMap,
  draftScheduleIds,
  options,
  onChangeOptions,
  onCopySuccess,
}: WhatsAppTemplatePanelProps) {
  const [previewMode, setPreviewMode] = useState<'raw' | 'chat'>('raw');
  const [localCopied, setLocalCopied] = useState(false);
  const [copiedDateKey, setCopiedDateKey] = useState<string | null>(null);

  const outletAllDateSchedules = getOutletSchedulesAcrossDates(
    activeOutletConfig.outletId,
    schedulesMap
  );
  const excludedSet = new Set(options.excludedDateKeys || []);

  const waText =
    options.scope === 'all'
      ? generateMultiOutletWhatsAppText(
          selectedDateKey,
          outletConfigs,
          schedulesMap,
          options
        )
      : options.scope === 'outlet-all-dates'
        ? generateOutletAllDatesWhatsAppText(
            activeOutletConfig,
            schedulesMap,
            options
          )
        : generateWhatsAppText(schedule, options);

  const toggleDateInclusion = (dateKey: string) => {
    const nextExcluded = new Set(options.excludedDateKeys || []);
    if (nextExcluded.has(dateKey)) {
      nextExcluded.delete(dateKey);
    } else {
      nextExcluded.add(dateKey);
    }
    onChangeOptions({
      ...options,
      excludedDateKeys: Array.from(nextExcluded),
    });
  };

  const handleCopy = async () => {
    await copyTextToClipboard(waText);
    setLocalCopied(true);
    onCopySuccess?.();
    setTimeout(() => setLocalCopied(false), 2000);
  };

  const handleCopySingleDate = async (item: ScheduleData) => {
    const singleText = generateWhatsAppText(item, {
      ...options,
      scope: 'single',
    });
    await copyTextToClipboard(singleText);
    setCopiedDateKey(item.dateKey);
    onCopySuccess?.();
    setTimeout(() => {
      setCopiedDateKey((prev) => (prev === item.dateKey ? null : prev));
    }, 2000);
  };

  const currentScheduleId = makeScheduleId(
    selectedDateKey,
    activeOutletConfig.outletId
  );
  const isCurrentDraft = draftScheduleIds.has(currentScheduleId);

  return (
    <section
      aria-label="Template Copy WhatsApp"
      className="no-print border border-slate-200 bg-white rounded-lg overflow-hidden flex flex-col"
    >
      {/* Header */}
      <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-bold text-slate-900">
            Template WA Copy
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 truncate">
            {options.scope === 'all'
              ? `Semua outlet · ${formatDateKeyToLabel(selectedDateKey)}`
              : options.scope === 'outlet-all-dates'
                ? `${activeOutletConfig.outletName} · ${outletAllDateSchedules.length - outletAllDateSchedules.filter((s) => excludedSet.has(s.dateKey)).length} tanggal`
                : `${activeOutletConfig.outletName} · ${formatDateKeyToLabel(selectedDateKey)}${isCurrentDraft ? ' (Draf)' : ''}`}
          </p>
        </div>

        {/* Raw vs Chat Preview Switch */}
        <div
          role="tablist"
          aria-label="Mode tampilan WA"
          className="inline-flex items-center rounded-md bg-slate-100 p-0.5 shrink-0"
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

      {/* Format, Date & Scope Controls */}
      <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3 space-y-3">
        {/* Cakupan Laporan WA */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">Cakupan</span>
          <div className="inline-flex items-center rounded-md bg-slate-200/70 p-0.5">
            <button
              type="button"
              onClick={() => onChangeOptions({ ...options, scope: 'single' })}
              className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                options.scope === 'single'
                  ? 'bg-white text-teal-800 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              1 Tanggal
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeOptions({ ...options, scope: 'outlet-all-dates' })
              }
              className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                options.scope === 'outlet-all-dates'
                  ? 'bg-white text-teal-800 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Tanggal
            </button>
            <button
              type="button"
              onClick={() => onChangeOptions({ ...options, scope: 'all' })}
              className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                options.scope === 'all'
                  ? 'bg-white text-teal-800 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Outlet
            </button>
          </div>
        </div>

        {/* Date Picker & Draft Dates Selector */}
        {options.scope !== 'outlet-all-dates' ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="wa-date-picker"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600"
              >
                <Calendar className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                <span>Tanggal Pilihan</span>
              </label>
              <input
                id="wa-date-picker"
                type="date"
                value={selectedDateKey}
                onChange={(e) => {
                  if (e.target.value) onChangeDateKey(e.target.value);
                }}
                className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs font-semibold text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            {options.scope === 'single' && outletAllDateSchedules.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {outletAllDateSchedules.map((item) => {
                  const id = makeScheduleId(item.dateKey, item.outletId);
                  const isActive = item.dateKey === selectedDateKey;
                  const isDraft = draftScheduleIds.has(id);
                  const mp = computeScheduleMetrics(item).totalMp;
                  return (
                    <button
                      key={item.dateKey}
                      type="button"
                      onClick={() => onChangeDateKey(item.dateKey)}
                      className={`rounded border px-2 py-0.5 font-mono text-[11px] transition-colors cursor-pointer ${
                        isActive
                          ? 'border-teal-700 bg-teal-700 text-white font-semibold'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {item.dateKey} · {mp}MP{isDraft ? ' (Draf)' : ''}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-md border border-slate-200 bg-white p-2.5 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-700">
                Jadwal {activeOutletConfig.outletName} ({outletAllDateSchedules.length} Tanggal)
              </span>
              {outletAllDateSchedules.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onChangeOptions({
                      ...options,
                      excludedDateKeys:
                        excludedSet.size > 0
                          ? []
                          : outletAllDateSchedules.map((s) => s.dateKey),
                    })
                  }
                  className="font-medium text-teal-800 hover:underline cursor-pointer"
                >
                  {excludedSet.size > 0 ? 'Pilih Semua' : 'Hapus Centang'}
                </button>
              )}
            </div>

            {outletAllDateSchedules.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                Belum ada draf atau jadwal untuk outlet ini.
              </p>
            ) : (
              <div className="max-h-36 overflow-y-auto divide-y divide-slate-100">
                {outletAllDateSchedules.map((item) => {
                  const id = makeScheduleId(item.dateKey, item.outletId);
                  const isIncluded = !excludedSet.has(item.dateKey);
                  const isDraft = draftScheduleIds.has(id);
                  const isCurrentSelected = item.dateKey === selectedDateKey;
                  const isRowCopied = copiedDateKey === item.dateKey;
                  const mp = computeScheduleMetrics(item).totalMp;
                  return (
                    <div
                      key={item.dateKey}
                      className={`flex items-center justify-between gap-2 py-1.5 px-1 rounded text-xs ${
                        isCurrentSelected ? 'bg-teal-50/70' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          aria-label={`Sertakan tanggal ${item.dateKey}`}
                          checked={isIncluded}
                          onChange={() => toggleDateInclusion(item.dateKey)}
                          className="rounded border-slate-300 text-teal-700 focus:ring-teal-700 cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => onChangeDateKey(item.dateKey)}
                          className="text-left font-mono text-[11px] font-medium text-slate-800 hover:text-teal-800 truncate cursor-pointer"
                          title="Klik untuk aktifkan tanggal ini"
                        >
                          {item.dateLabel || formatDateKeyToLabel(item.dateKey)}
                        </button>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                        <span
                          className={
                            isDraft
                              ? 'font-semibold text-amber-700'
                              : 'text-emerald-700'
                          }
                        >
                          {isDraft ? 'Draf' : 'Cloud'}
                        </span>
                        <span className="font-bold text-slate-700">
                          {mp} MP
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopySingleDate(item)}
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-sans font-semibold transition-colors cursor-pointer ${
                            isRowCopied
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-600 hover:text-teal-800'
                          }`}
                          title="Salin WA tanggal ini saja"
                        >
                          {isRowCopied ? (
                            <Check className="h-2.5 w-2.5" aria-hidden="true" />
                          ) : (
                            <Copy className="h-2.5 w-2.5" aria-hidden="true" />
                          )}
                          <span>{isRowCopied ? 'Disalin' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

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

          {(options.style !== 'compact' || options.scope !== 'single') && (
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
          onClick={() => void handleCopy()}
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
