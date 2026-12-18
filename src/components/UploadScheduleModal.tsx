import { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { OutletConfig, ScheduleData, ShiftWave } from '../types/schedule';
import {
  computeScheduleMetrics,
  formatDateKeyToLabel,
  timeToDecimalHours,
} from '../utils/scheduleDefaults';

interface UploadScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDateKey: string;
  activeOutletConfig: OutletConfig;
  onApplySchedules: (schedules: ScheduleData[]) => void;
}

interface ParsedApiRole {
  role: string;
  count: number;
  isCasual: boolean;
}

interface ParsedApiShift {
  startTime: string;
  endTime: string;
  label: string;
  roles: ParsedApiRole[];
}

interface ParsedApiDeduction {
  division: string;
  off: number;
  sick: number;
}

interface ParsedApiSchedule {
  dateKey: string;
  shifts: ParsedApiShift[];
  divisionDeductions: ParsedApiDeduction[];
  notes?: string;
}

const CORE_DIVISIONS = [
  'Leader',
  'Greeter',
  'Cashier',
  'Food Checker',
  'Waiter',
  'Casual',
] as const;

function normalizeDivisionName(raw: string, isCasualFlag: boolean): {
  role: string;
  isCasual: boolean;
} {
  const clean = (raw || '').trim().toLowerCase();
  if (
    isCasualFlag ||
    clean.includes('casual') ||
    clean === 'dw' ||
    clean.includes('daily worker') ||
    clean.includes('part time') ||
    clean.includes('part-time')
  ) {
    return { role: 'Casual', isCasual: true };
  }
  if (
    clean.includes('leader') ||
    clean.includes('captain') ||
    clean === 'mod' ||
    clean.includes('spv')
  ) {
    return { role: 'Leader', isCasual: false };
  }
  if (
    clean.includes('greeter') ||
    clean.includes('host') ||
    clean.includes('recept')
  ) {
    return { role: 'Greeter', isCasual: false };
  }
  if (clean.includes('cashier') || clean.includes('kasir')) {
    return { role: 'Cashier', isCasual: false };
  }
  if (
    clean.includes('checker') ||
    clean === 'fc' ||
    clean.includes('expedit')
  ) {
    return { role: 'Food Checker', isCasual: false };
  }
  return { role: 'Waiter', isCasual: false };
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

async function prepareImageForUpload(file: File): Promise<{
  dataUrl: string;
  mimeType: string;
}> {
  const fallbackMime = file.type || 'image/jpeg';
  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Decode image failed'));
        el.src = objectUrl;
      });

      const maxDim = 2200;
      const scale = Math.min(
        1,
        maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
      );
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const raw = await readFileAsBase64(file);
        return { dataUrl: raw, mimeType: fallbackMime };
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const compressed = canvas.toDataURL('image/jpeg', 0.9);
      return { dataUrl: compressed, mimeType: 'image/jpeg' };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    const raw = await readFileAsBase64(file);
    return { dataUrl: raw, mimeType: fallbackMime };
  }
}

async function extractSpreadsheetText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const parts: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const csv = XLSX.utils.sheet_to_csv(sheet, {
      blankrows: false,
      FS: '\t',
    });
    const nonEmptyLines = csv
      .split(/\r?\n/)
      .filter((line) => line.replace(/\t/g, '').trim().length > 0);
    if (nonEmptyLines.length > 0) {
      parts.push(`=== SHEET: ${sheetName} ===\n${nonEmptyLines.join('\n')}`);
    }
  }

  return parts.join('\n\n');
}

function toScheduleDataList(
  apiSchedules: ParsedApiSchedule[],
  outletConfig: OutletConfig,
  fallbackDateKey: string
): ScheduleData[] {
  const now = Date.now();
  return apiSchedules
    .filter((item) => item && typeof item === 'object')
    .map((item, dateIdx) => {
      const validDate = /^\d{4}-\d{2}-\d{2}$/.test(String(item.dateKey || '').trim())
        ? String(item.dateKey).trim()
        : fallbackDateKey;

      const shifts: ShiftWave[] = (Array.isArray(item.shifts) ? item.shifts : [])
        .map((s, sIdx) => {
          const mergedRoles = new Map<
            string,
            { role: string; count: number; isCasual: boolean }
          >();

          for (const r of Array.isArray(s.roles) ? s.roles : []) {
            const count = Math.max(0, Math.round(Number(r.count) || 0));
            if (count <= 0) continue;
            const norm = normalizeDivisionName(r.role, Boolean(r.isCasual));
            const key = `${norm.role}__${norm.isCasual ? 'c' : 's'}`;
            const prev = mergedRoles.get(key);
            if (prev) {
              prev.count += count;
            } else {
              mergedRoles.set(key, {
                role: norm.role,
                count,
                isCasual: norm.isCasual,
              });
            }
          }

          const roles = Array.from(mergedRoles.values()).map((r, rIdx) => ({
            id: `role-up-${now}-${dateIdx}-${sIdx}-${rIdx}`,
            role: r.role,
            count: r.count,
            isCasual: r.isCasual,
            staffNames: Array.from({ length: r.count }, () => ''),
            notes: '',
          }));

          return {
            id: `shift-up-${now}-${dateIdx}-${sIdx}`,
            startTime: String(s.startTime || '9.00').replace(':', '.').trim(),
            endTime: String(s.endTime || '17.00').replace(':', '.').trim(),
            label: String(s.label || `Shift ${sIdx + 1}`).trim(),
            roles,
          };
        })
        .filter((s) => s.roles.length > 0)
        .sort(
          (a, b) =>
            timeToDecimalHours(a.startTime) - timeToDecimalHours(b.startTime)
        );

      const dedMap = new Map<string, { division: string; off: number; sick: number }>();
      for (const d of Array.isArray(item.divisionDeductions)
        ? item.divisionDeductions
        : []) {
        const norm = normalizeDivisionName(d.division, false);
        if (norm.isCasual) continue;
        const off = Math.max(0, Math.round(Number(d.off) || 0));
        const sick = Math.max(0, Math.round(Number(d.sick) || 0));
        const existing = dedMap.get(norm.role);
        if (existing) {
          existing.off += off;
          existing.sick += sick;
        } else {
          dedMap.set(norm.role, { division: norm.role, off, sick });
        }
      }

      const divisionDeductions = Array.from(dedMap.values()).filter(
        (d) => d.off > 0 || d.sick > 0
      );
      const offCount = divisionDeductions.reduce((sum, d) => sum + d.off, 0);
      const sickCount = divisionDeductions.reduce((sum, d) => sum + d.sick, 0);

      return {
        dateKey: validDate,
        outletId: outletConfig.outletId,
        outlet: outletConfig.outletName,
        dateLabel: formatDateKeyToLabel(validDate),
        offCount,
        sickCount,
        staffDayOff: '-',
        staffSick: '-',
        divisionDeductions,
        notes: String(item.notes || '').trim(),
        shifts,
      };
    })
    .filter(
      (s) => s.shifts.length > 0 || s.offCount > 0 || s.sickCount > 0
    )
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

export function UploadScheduleModal({
  isOpen,
  onClose,
  selectedDateKey,
  activeOutletConfig,
  onApplySchedules,
}: UploadScheduleModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [previewImageUrl, setPreviewImageUrl] = useState('');
  const [manualText, setManualText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [parsedSchedules, setParsedSchedules] = useState<ScheduleData[]>([]);
  const [excludedDates, setExcludedDates] = useState<Set<string>>(new Set());

  if (!isOpen) return null;

  const resetModalState = () => {
    setSelectedFileName('');
    setPreviewImageUrl('');
    setManualText('');
    setErrorMsg('');
    setParsedSchedules([]);
    setExcludedDates(new Set());
  };

  const handleClose = () => {
    if (isParsing) return;
    resetModalState();
    onClose();
  };

  const runParseRequest = async (payload: {
    textContent?: string;
    fileName?: string;
    fileBase64?: string;
    mimeType?: string;
  }) => {
    setIsParsing(true);
    setErrorMsg('');
    setParsedSchedules([]);
    setExcludedDates(new Set());

    try {
      const response = await fetch('/api/parse-schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          fallbackDateKey: selectedDateKey,
          outletName: activeOutletConfig.outletName,
        }),
      });

      const data = (await response.json()) as {
        schedules?: ParsedApiSchedule[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || 'Gagal membaca file schedule.');
      }

      const normalized = toScheduleDataList(
        Array.isArray(data.schedules) ? data.schedules : [],
        activeOutletConfig,
        selectedDateKey
      );

      if (normalized.length === 0) {
        throw new Error(
          'Tidak ditemukan data shift atau OFF pada file/foto yang diunggah. Pastikan foto/file schedule terbaca jelas.'
        );
      }

      setParsedSchedules(normalized);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Terjadi kendala saat memproses file/foto schedule.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSelectedFileName(file.name);
    setPreviewImageUrl('');
    const lowerName = file.name.toLowerCase();

    try {
      if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
        const textContent = await extractSpreadsheetText(file);
        if (!textContent.trim()) {
          throw new Error('File Excel kosong atau tidak memiliki isi sel.');
        }
        await runParseRequest({
          textContent,
          fileName: file.name,
        });
      } else if (
        lowerName.endsWith('.csv') ||
        lowerName.endsWith('.tsv') ||
        lowerName.endsWith('.txt') ||
        file.type.startsWith('text/')
      ) {
        const textContent = await file.text();
        if (!textContent.trim()) {
          throw new Error('File teks/CSV kosong.');
        }
        await runParseRequest({
          textContent,
          fileName: file.name,
        });
      } else if (
        file.type.startsWith('image/') ||
        /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(lowerName)
      ) {
        const prepared = await prepareImageForUpload(file);
        setPreviewImageUrl(prepared.dataUrl);
        await runParseRequest({
          fileName: file.name,
          fileBase64: prepared.dataUrl,
          mimeType: prepared.mimeType,
        });
      } else if (
        file.type === 'application/pdf' ||
        lowerName.endsWith('.pdf')
      ) {
        const fileBase64 = await readFileAsBase64(file);
        await runParseRequest({
          fileName: file.name,
          fileBase64,
          mimeType: 'application/pdf',
        });
      } else {
        throw new Error(
          'Format file belum didukung. Gunakan Foto/Gambar (.jpg/.png), Excel (.xlsx/.xls), CSV, atau PDF.'
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membaca file/foto yang dipilih.'
      );
    }
  };

  const handleParseManualText = async () => {
    if (!manualText.trim()) {
      setErrorMsg('Tempelkan data schedule terlebih dahulu atau pilih file/foto.');
      return;
    }
    setPreviewImageUrl('');
    setSelectedFileName('Teks Schedule Tempel');
    await runParseRequest({
      textContent: manualText,
      fileName: 'pasted-schedule.txt',
    });
  };

  const toggleDateSelection = (dateKey: string) => {
    setExcludedDates((prev) => {
      const next = new Set(prev);
      if (next.has(dateKey)) {
        next.delete(dateKey);
      } else {
        next.add(dateKey);
      }
      return next;
    });
  };

  const selectedSchedules = parsedSchedules.filter(
    (s) => !excludedDates.has(s.dateKey)
  );

  const handleApply = () => {
    if (selectedSchedules.length === 0) return;
    onApplySchedules(selectedSchedules);
    resetModalState();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-schedule-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-lg border border-slate-200 bg-white shadow-xl overflow-hidden">
        {/* Header */}
        <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <h2
              id="upload-schedule-title"
              className="font-display text-base font-bold text-slate-900"
            >
              Upload File / Foto Schedule — {activeOutletConfig.outletName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Membaca otomatis setiap tanggal, shift, dan data OFF per divisi dari foto schedule, Excel, CSV, atau PDF (hanya jumlah man power, tanpa nama staff).
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isParsing}
            aria-label="Tutup modal upload schedule"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Supported Divisions Info */}
          <div className="rounded-md border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-950 space-y-1">
            <div className="font-semibold">
              Divisi Man Power yang Dibaca Otomatis (Tanpa Nama Staff):
            </div>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {CORE_DIVISIONS.map((div) => (
                <span
                  key={div}
                  className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                    div === 'Casual'
                      ? 'border-amber-300 bg-amber-50 text-amber-800'
                      : 'border-indigo-200 bg-white text-indigo-900'
                  }`}
                >
                  {div}
                </span>
              ))}
            </div>
          </div>

          {/* File & Photo Upload Dropzone */}
          <div className="rounded-lg border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.tsv,.txt,.pdf,image/*"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <div className="flex items-center justify-center gap-3 text-slate-400">
              <ImageIcon className="h-6 w-6 text-indigo-700" aria-hidden="true" />
              <FileSpreadsheet className="h-6 w-6 text-emerald-700" aria-hidden="true" />
              <FileText className="h-6 w-6 text-rose-700" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Upload Foto Schedule, Excel, CSV, atau PDF
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Mendukung foto kertas roster / screenshot jadwal, file Excel (.xlsx/.xls), CSV, dan PDF.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={isParsing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {isParsing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Sedang Membaca Schedule...</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pilih File / Foto Galeri</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isParsing}
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-md border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
                <span>Ambil Foto Schedule</span>
              </button>
            </div>

            {selectedFileName && !isParsing && (
              <div className="pt-1 font-mono text-xs text-slate-600">
                File aktif: {selectedFileName}
              </div>
            )}
          </div>

          {/* Photo Thumbnail Preview */}
          {previewImageUrl && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  Pratinjau Foto Schedule
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {selectedFileName}
                </span>
              </div>
              <img
                src={previewImageUrl}
                alt="Pratinjau foto schedule yang diunggah"
                className="max-h-56 w-auto mx-auto rounded border border-slate-200 object-contain bg-white"
              />
            </div>
          )}

          {/* Optional Paste Text Area */}
          {parsedSchedules.length === 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="upload-paste-text"
                  className="text-xs font-semibold text-slate-700"
                >
                  Atau Tempel Data Tabel / Teks Schedule Langsung:
                </label>
                <button
                  type="button"
                  disabled={isParsing || !manualText.trim()}
                  onClick={() => void handleParseManualText()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Baca Teks Schedule</span>
                </button>
              </div>
              <textarea
                id="upload-paste-text"
                rows={4}
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                placeholder="Tempel salinan tabel dari Excel / Google Sheets / catatan jadwal..."
                className="w-full rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-700 focus:bg-white focus:outline-none"
              />
            </div>
          )}

          {/* Error State */}
          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-md border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Parsed Multi-Date Preview */}
          {parsedSchedules.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-emerald-800 inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <span>
                    Terdeteksi {parsedSchedules.length} tanggal schedule ({selectedSchedules.length} dipilih)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setExcludedDates(
                      excludedDates.size > 0
                        ? new Set()
                        : new Set(parsedSchedules.map((s) => s.dateKey))
                    )
                  }
                  className="text-xs font-semibold text-teal-800 hover:underline cursor-pointer"
                >
                  {excludedDates.size > 0 ? 'Pilih Semua Tanggal' : 'Batal Pilih Semua'}
                </button>
              </div>

              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {parsedSchedules.map((sched) => {
                  const isChecked = !excludedDates.has(sched.dateKey);
                  const metrics = computeScheduleMetrics(sched);
                  return (
                    <div
                      key={sched.dateKey}
                      className={`rounded-md border p-3 text-xs transition-colors ${
                        isChecked
                          ? 'border-teal-200 bg-teal-50/30'
                          : 'border-slate-200 bg-slate-50 opacity-60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 font-semibold text-slate-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleDateSelection(sched.dateKey)}
                            className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                          />
                          <span className="font-mono">{sched.dateKey}</span>
                          <span>· {sched.dateLabel}</span>
                        </label>
                        <div className="font-mono text-[11px] font-bold text-teal-800">
                          {metrics.staffInCharge} Staff + {metrics.casualCount} Casual = {metrics.totalMp} MP
                          {metrics.offCount > 0 && (
                            <span className="ml-2 text-rose-700">
                              · OFF: {metrics.offCount}
                            </span>
                          )}
                          {metrics.sickCount > 0 && (
                            <span className="ml-1.5 text-orange-700">
                              · SICK: {metrics.sickCount}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Shift Breakdown */}
                      <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {sched.shifts.map((sh) => (
                          <div
                            key={sh.id}
                            className="rounded border border-slate-200 bg-white px-2.5 py-1.5"
                          >
                            <div className="font-mono text-[11px] font-bold text-indigo-900">
                              {sh.startTime}–{sh.endTime} ({sh.label})
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-700">
                              {sh.roles
                                .map((r) => `${r.count} ${r.role}`)
                                .join(' · ')}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* OFF/SICK per division */}
                      {sched.divisionDeductions.length > 0 && (
                        <div className="mt-2 text-[11px] text-rose-800 font-medium">
                          OFF/SICK Divisi:{' '}
                          {sched.divisionDeductions
                            .map((d) => {
                              const parts: string[] = [];
                              if (d.off > 0) parts.push(`${d.off} OFF`);
                              if (d.sick > 0) parts.push(`${d.sick} SICK`);
                              return `${d.division} (${parts.join(', ')})`;
                            })
                            .join(' · ')}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 bg-slate-50 px-5 py-3.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleClose}
            disabled={isParsing}
            className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            Batal
          </button>

          <button
            type="button"
            disabled={isParsing || selectedSchedules.length === 0}
            onClick={handleApply}
            className="inline-flex items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Terapkan {selectedSchedules.length > 0 ? `${selectedSchedules.length} Tanggal ` : ''}ke Working Schedule
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
