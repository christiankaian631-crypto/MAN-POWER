import { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Crop,
  FileJson,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  RotateCw,
  Sparkles,
  Undo2,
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

function normalizeClockInTime(rawTime: string): string | null {
  const cleaned = String(rawTime || '')
    .trim()
    .replace(/\s+/g, '');
  if (!cleaned) return null;

  const lower = cleaned.toLowerCase();
  if (
    lower === '0' ||
    lower === '00' ||
    lower === 'o' ||
    lower === 'off' ||
    lower === 'do' ||
    lower === 'l' ||
    lower === 'libur' ||
    lower === 'x' ||
    lower === 'ct' ||
    lower === 'cuti' ||
    lower === 'al' ||
    lower === '-'
  ) {
    return null;
  }

  // Standard HH.MM or HH:MM format (e.g., "09:00", "9.00", "12.30")
  const explicitMatch = cleaned.match(/(\d{1,2})[:.](\d{2})/);
  if (explicitMatch) {
    const h = parseInt(explicitMatch[1], 10);
    const m = parseInt(explicitMatch[2], 10);
    if (!Number.isNaN(h) && h >= 1 && h <= 23 && !Number.isNaN(m) && m >= 0 && m <= 59) {
      return `${h}.${String(m).padStart(2, '0')}`;
    }
  }

  // Schedule codes like "m96", "M12", "P9", "S14", "0930" -> focus strictly on clock-in hour
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return null;
  if (/^0+$/.test(digits)) return null;

  if (digits.length === 4) {
    const h = parseInt(digits.slice(0, 2), 10);
    const mStr = digits.slice(2, 4);
    if (h >= 5 && h <= 23 && ['00', '15', '30', '45'].includes(mStr)) {
      return `${h}.${mStr}`;
    }
  }

  if (digits.length === 3) {
    const h1 = parseInt(digits.slice(0, 1), 10);
    const mStr = digits.slice(1, 3);
    if (h1 >= 5 && h1 <= 9 && ['00', '15', '30', '45'].includes(mStr)) {
      return `${h1}.${mStr}`;
    }
  }

  if (digits.length >= 2) {
    const firstTwo = parseInt(digits.slice(0, 2), 10);
    if (firstTwo >= 6 && firstTwo <= 23) {
      return `${firstTwo}.00`;
    }
  }

  const firstOne = parseInt(digits.slice(0, 1), 10);
  if (firstOne >= 5 && firstOne <= 9) {
    return `${firstOne}.00`;
  }

  return null;
}

function inferEndTimeFromStart(startTime: string): string {
  const [hStr, mStr = '00'] = startTime.split('.');
  const h = parseInt(hStr, 10);
  if (Number.isNaN(h)) return '17.00';
  const endHour = (h + 8) % 24;
  return `${endHour}.${mStr.padStart(2, '0')}`;
}

function inferWaveLabel(startTime: string, fallbackIndex: number): string {
  const hour = parseInt(startTime.split('.')[0], 10);
  if (!Number.isNaN(hour)) {
    if (hour <= 10) return 'Opening';
    if (hour <= 11) return 'Mid Shift';
    if (hour >= 12) return 'Peak & Closing';
  }
  return `Shift ${fallbackIndex + 1}`;
}

function inferImageMimeType(file: File): string {
  const t = (file.type || '').toLowerCase();
  if (t === 'image/jpg') return 'image/jpeg';
  if (t.startsWith('image/')) return t;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

const MAX_UPLOAD_IMAGE_DIM = 1600;
const WORKING_SOURCE_MAX_DIM = 1800;
const TARGET_MAX_IMAGE_BYTES = 550 * 1024;
const MIN_CROP_SIZE = 0.08;

interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type CropDragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e';

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.floor((base64.length * 3) / 4);
}

function drawRegionToCanvas(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  maxDim: number,
  highContrastOcr: boolean = false
): HTMLCanvasElement {
  const scale = Math.min(1, maxDim / Math.max(sw, sh, 1));
  const width = Math.max(1, Math.round(sw * scale));
  const height = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    if (highContrastOcr && typeof ctx.filter === 'string') {
      ctx.filter = 'contrast(1.32) brightness(1.06)';
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
    ctx.filter = 'none';
  }
  return canvas;
}

function compressImageToSmallJpeg(
  img: HTMLImageElement,
  crop?: CropRect,
  highContrastOcr: boolean = false
): { dataUrl: string; mimeType: string; byteSize: number } {
  const natW = img.naturalWidth || img.width || 1;
  const natH = img.naturalHeight || img.height || 1;
  const sx = crop ? Math.round(crop.x * natW) : 0;
  const sy = crop ? Math.round(crop.y * natH) : 0;
  const sw = crop ? Math.max(1, Math.round(crop.width * natW)) : natW;
  const sh = crop ? Math.max(1, Math.round(crop.height * natH)) : natH;

  const dimSteps = [MAX_UPLOAD_IMAGE_DIM, 1360, 1120];
  const qualitySteps = [0.82, 0.72, 0.62, 0.52];

  let bestUrl = '';
  let bestBytes = Infinity;

  for (const dim of dimSteps) {
    const canvas = drawRegionToCanvas(
      img,
      sx,
      sy,
      sw,
      sh,
      dim,
      highContrastOcr
    );
    for (const q of qualitySteps) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      const bytes = estimateDataUrlBytes(candidate);
      bestUrl = candidate;
      bestBytes = bytes;
      if (bytes <= TARGET_MAX_IMAGE_BYTES) {
        return { dataUrl: candidate, mimeType: 'image/jpeg', byteSize: bytes };
      }
    }
  }

  return { dataUrl: bestUrl, mimeType: 'image/jpeg', byteSize: bestBytes };
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Decode image failed'));
    el.src = src;
  });
}

async function rotateImageDataUrl90(sourceUrl: string): Promise<string> {
  const img = await loadHtmlImage(sourceUrl);
  const natW = img.naturalWidth || img.width || 1;
  const natH = img.naturalHeight || img.height || 1;
  const canvas = document.createElement('canvas');
  canvas.width = natH;
  canvas.height = natW;
  const ctx = canvas.getContext('2d');
  if (!ctx) return sourceUrl;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(img, -natW / 2, -natH / 2);
  return canvas.toDataURL('image/jpeg', 0.88);
}

async function cropAndCompressImage(
  sourceUrl: string,
  crop?: CropRect,
  highContrastOcr: boolean = false
): Promise<{ dataUrl: string; mimeType: string; byteSize: number }> {
  const img = await loadHtmlImage(sourceUrl);
  return compressImageToSmallJpeg(img, crop, highContrastOcr);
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
  workingSourceUrl: string;
  mimeType: string;
  originalBytes: number;
  compressedBytes: number;
}> {
  const fallbackMime = inferImageMimeType(file);
  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadHtmlImage(objectUrl);
      const natW = img.naturalWidth || 1;
      const natH = img.naturalHeight || 1;

      const workingCanvas = drawRegionToCanvas(
        img,
        0,
        0,
        natW,
        natH,
        WORKING_SOURCE_MAX_DIM
      );
      const workingSourceUrl = workingCanvas.toDataURL('image/jpeg', 0.86);
      const small = compressImageToSmallJpeg(img);

      return {
        dataUrl: small.dataUrl,
        workingSourceUrl,
        mimeType: 'image/jpeg',
        originalBytes: file.size,
        compressedBytes: small.byteSize,
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    const raw = await readFileAsBase64(file);
    const bytes = estimateDataUrlBytes(raw) || file.size;
    return {
      dataUrl: raw,
      workingSourceUrl: raw,
      mimeType: fallbackMime,
      originalBytes: file.size,
      compressedBytes: bytes,
    };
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

      // Group & merge shifts by normalized clock-in startTime (ignores schedule code variants)
      const shiftMap = new Map<
        string,
        {
          startTime: string;
          endTime: string;
          label: string;
          mergedRoles: Map<
            string,
            { role: string; count: number; isCasual: boolean }
          >;
        }
      >();

      (Array.isArray(item.shifts) ? item.shifts : []).forEach((s, sIdx) => {
        const normalizedStart = normalizeClockInTime(String(s?.startTime || ''));
        if (!normalizedStart) return;

        const explicitEndMatch = String(s?.endTime || '')
          .trim()
          .match(/(\d{1,2})[:.](\d{2})/);
        const normalizedEnd = explicitEndMatch
          ? `${parseInt(explicitEndMatch[1], 10)}.${explicitEndMatch[2]}`
          : inferEndTimeFromStart(normalizedStart);

        let wave = shiftMap.get(normalizedStart);
        if (!wave) {
          wave = {
            startTime: normalizedStart,
            endTime: normalizedEnd,
            label:
              String(s?.label || '').trim() ||
              inferWaveLabel(normalizedStart, sIdx),
            mergedRoles: new Map(),
          };
          shiftMap.set(normalizedStart, wave);
        }

        for (const r of Array.isArray(s?.roles) ? s.roles : []) {
          const count = Math.max(0, Math.round(Number(r?.count) || 0));
          if (count <= 0) continue;
          const norm = normalizeDivisionName(String(r?.role || ''), Boolean(r?.isCasual));
          const key = `${norm.role}__${norm.isCasual ? 'c' : 's'}`;
          const prev = wave.mergedRoles.get(key);
          if (prev) {
            prev.count += count;
          } else {
            wave.mergedRoles.set(key, {
              role: norm.role,
              count,
              isCasual: norm.isCasual,
            });
          }
        }
      });

      const shifts: ShiftWave[] = Array.from(shiftMap.values())
        .map((wave, sIdx) => {
          const roles = Array.from(wave.mergedRoles.values()).map((r, rIdx) => ({
            id: `role-up-${now}-${dateIdx}-${sIdx}-${rIdx}`,
            role: r.role,
            count: r.count,
            isCasual: r.isCasual,
            staffNames: Array.from({ length: r.count }, () => ''),
            notes: '',
          }));

          return {
            id: `shift-up-${now}-${dateIdx}-${sIdx}`,
            startTime: wave.startTime,
            endTime: wave.endTime,
            label: wave.label,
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

function tryParseDirectJsonSchedule(
  rawText: string,
  outletConfig: OutletConfig,
  fallbackDateKey: string
): ScheduleData[] | null {
  try {
    const parsed = JSON.parse(rawText.trim()) as unknown;
    let rawArray: ParsedApiSchedule[] | null = null;

    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      Array.isArray((parsed as { schedules?: unknown[] }).schedules)
    ) {
      rawArray = (parsed as { schedules: ParsedApiSchedule[] }).schedules;
    } else if (Array.isArray(parsed)) {
      const hasShiftItems = parsed.some(
        (item) =>
          item &&
          typeof item === 'object' &&
          ('shifts' in item || 'divisionDeductions' in item)
      );
      if (hasShiftItems) {
        rawArray = parsed as ParsedApiSchedule[];
      }
    } else if (
      parsed &&
      typeof parsed === 'object' &&
      ('shifts' in parsed || 'divisionDeductions' in parsed)
    ) {
      rawArray = [parsed as ParsedApiSchedule];
    }

    if (!rawArray) return null;
    const normalized = toScheduleDataList(rawArray, outletConfig, fallbackDateKey);
    return normalized.length > 0 ? normalized : null;
  } catch {
    return null;
  }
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
  const cropContainerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    handle: CropDragHandle;
    startX: number;
    startY: number;
    initialRect: CropRect;
  } | null>(null);

  const [selectedFileName, setSelectedFileName] = useState('');
  const [originalImageUrl, setOriginalImageUrl] = useState('');
  const [previewImageUrl, setPreviewImageUrl] = useState('');
  const [previewMimeType, setPreviewMimeType] = useState('image/jpeg');
  const [imageSizeInfo, setImageSizeInfo] = useState<{
    originalBytes: number;
    compressedBytes: number;
  } | null>(null);
  const [isCropping, setIsCropping] = useState(false);
  const [isCropped, setIsCropped] = useState(false);
  const [cropRect, setCropRect] = useState<CropRect>({
    x: 0.05,
    y: 0.05,
    width: 0.9,
    height: 0.9,
  });

  const [manualText, setManualText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parsingMode, setParsingMode] = useState<'photo' | 'document'>('document');
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [highContrastOcr, setHighContrastOcr] = useState(false);
  const [photoAiNote, setPhotoAiNote] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [showOcrText, setShowOcrText] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [parsedSchedules, setParsedSchedules] = useState<ScheduleData[]>([]);
  const [excludedDates, setExcludedDates] = useState<Set<string>>(new Set());

  if (!isOpen) return null;

  const resetModalState = () => {
    setSelectedFileName('');
    setOriginalImageUrl('');
    setPreviewImageUrl('');
    setPreviewMimeType('image/jpeg');
    setImageSizeInfo(null);
    setIsCropping(false);
    setIsCropped(false);
    setCropRect({ x: 0.05, y: 0.05, width: 0.9, height: 0.9 });
    setManualText('');
    setParsingMode('document');
    setIsDraggingOver(false);
    setHighContrastOcr(false);
    setPhotoAiNote('');
    setOcrText('');
    setShowOcrText(false);
    setErrorMsg('');
    setParsedSchedules([]);
    setExcludedDates(new Set());
  };

  const handleClose = () => {
    if (isParsing) return;
    resetModalState();
    onClose();
  };

  const runParseRequest = async (
    payload: {
      textContent?: string;
      fileName?: string;
      fileBase64?: string;
      mimeType?: string;
    },
    mode: 'photo' | 'document' = 'document'
  ) => {
    setParsingMode(mode);
    setIsParsing(true);
    setErrorMsg('');
    setPhotoAiNote('');
    setOcrText('');
    setParsedSchedules([]);
    setExcludedDates(new Set());

    const endpoint =
      mode === 'photo' ? '/api/parse-schedule-photo' : '/api/parse-schedule';

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          fallbackDateKey: selectedDateKey,
          outletName: activeOutletConfig.outletName,
        }),
      });

      const rawResp = await response.text();
      let data: {
        schedules?: ParsedApiSchedule[];
        photoQualityNote?: string;
        ocrText?: string;
        error?: string;
      } = {};

      if (rawResp.trim()) {
        try {
          data = JSON.parse(rawResp) as {
            schedules?: ParsedApiSchedule[];
            photoQualityNote?: string;
            ocrText?: string;
            error?: string;
          };
        } catch {
          throw new Error(
            response.ok
              ? 'Respons server bukan format JSON yang valid.'
              : `Server mengembalikan error (${response.status}). Silakan coba lagi atau crop area tabel foto.`
          );
        }
      }

      if (!response.ok) {
        throw new Error(data.error || 'Gagal membaca file/foto schedule.');
      }

      if (data.photoQualityNote) {
        setPhotoAiNote(data.photoQualityNote);
      }
      if (data.ocrText) {
        setOcrText(data.ocrText);
      }

      const normalized = toScheduleDataList(
        Array.isArray(data.schedules) ? data.schedules : [],
        activeOutletConfig,
        selectedDateKey
      );

      if (normalized.length === 0) {
        throw new Error(
          mode === 'photo'
            ? 'OCR Foto tidak menemukan data shift atau OFF pada gambar ini. Coba gunakan tombol Crop Foto atau aktifkan Mode Kontras Tinggi OCR.'
            : 'Tidak ditemukan data shift atau OFF pada file yang diunggah. Pastikan isi jadwal terbaca jelas.'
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

  const processSelectedFile = async (file: File) => {
    setSelectedFileName(file.name);
    setOriginalImageUrl('');
    setPreviewImageUrl('');
    setImageSizeInfo(null);
    setIsCropping(false);
    setIsCropped(false);
    setPhotoAiNote('');
    setErrorMsg('');
    const lowerName = file.name.toLowerCase();

    try {
      if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
        const textContent = await extractSpreadsheetText(file);
        if (!textContent.trim()) {
          throw new Error('File Excel kosong atau tidak memiliki isi sel.');
        }
        await runParseRequest(
          {
            textContent,
            fileName: file.name,
          },
          'document'
        );
      } else if (
        lowerName.endsWith('.json') ||
        file.type === 'application/json'
      ) {
        const textContent = await file.text();
        if (!textContent.trim()) {
          throw new Error('File JSON kosong.');
        }
        const directParsed = tryParseDirectJsonSchedule(
          textContent,
          activeOutletConfig,
          selectedDateKey
        );
        if (directParsed) {
          setParsedSchedules(directParsed);
          return;
        }
        await runParseRequest(
          {
            textContent,
            fileName: file.name,
          },
          'document'
        );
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
        await runParseRequest(
          {
            textContent,
            fileName: file.name,
          },
          'document'
        );
      } else if (
        file.type.startsWith('image/') ||
        /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(lowerName)
      ) {
        const prepared = await prepareImageForUpload(file);
        setOriginalImageUrl(prepared.workingSourceUrl);
        setPreviewImageUrl(prepared.dataUrl);
        setPreviewMimeType(prepared.mimeType);
        setImageSizeInfo({
          originalBytes: prepared.originalBytes,
          compressedBytes: prepared.compressedBytes,
        });
        setCropRect({ x: 0.05, y: 0.05, width: 0.9, height: 0.9 });
        await runParseRequest(
          {
            fileName: file.name,
            fileBase64: prepared.dataUrl,
            mimeType: prepared.mimeType,
          },
          'photo'
        );
      } else if (
        file.type === 'application/pdf' ||
        lowerName.endsWith('.pdf')
      ) {
        const fileBase64 = await readFileAsBase64(file);
        await runParseRequest(
          {
            fileName: file.name,
            fileBase64,
            mimeType: 'application/pdf',
          },
          'document'
        );
      } else {
        throw new Error(
          'Format file belum didukung. Gunakan Foto/Gambar (.jpg/.png), JSON (.json), Excel (.xlsx/.xls), CSV, atau PDF.'
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membaca file/foto yang dipilih.'
      );
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleStartCrop = () => {
    if (!originalImageUrl || isParsing) return;
    setCropRect({ x: 0.05, y: 0.05, width: 0.9, height: 0.9 });
    setIsCropping(true);
  };

  const handleCropPointerDown = (
    handle: CropDragHandle,
    e: React.PointerEvent<HTMLElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      initialRect: { ...cropRect },
    };
  };

  const handleCropPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current;
    const container = cropContainerRef.current;
    if (!drag || !container) return;

    const bounds = container.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    const dx = (e.clientX - drag.startX) / bounds.width;
    const dy = (e.clientY - drag.startY) / bounds.height;
    const init = drag.initialRect;

    let left = init.x;
    let top = init.y;
    let right = init.x + init.width;
    let bottom = init.y + init.height;

    if (drag.handle === 'move') {
      const nextX = Math.max(0, Math.min(1 - init.width, init.x + dx));
      const nextY = Math.max(0, Math.min(1 - init.height, init.y + dy));
      setCropRect({
        x: nextX,
        y: nextY,
        width: init.width,
        height: init.height,
      });
      return;
    }

    if (drag.handle.includes('w')) {
      left = Math.max(0, Math.min(right - MIN_CROP_SIZE, init.x + dx));
    }
    if (drag.handle.includes('e')) {
      right = Math.min(1, Math.max(left + MIN_CROP_SIZE, init.x + init.width + dx));
    }
    if (drag.handle.includes('n')) {
      top = Math.max(0, Math.min(bottom - MIN_CROP_SIZE, init.y + dy));
    }
    if (drag.handle.includes('s')) {
      bottom = Math.min(1, Math.max(top + MIN_CROP_SIZE, init.y + init.height + dy));
    }

    setCropRect({
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
    });
  };

  const handleCropPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture already released
      }
    }
  };

  const handleRotateOriginal = async () => {
    if (!originalImageUrl || isParsing) return;
    try {
      const rotated = await rotateImageDataUrl90(originalImageUrl);
      setOriginalImageUrl(rotated);
      setCropRect({ x: 0.05, y: 0.05, width: 0.9, height: 0.9 });
    } catch {
      setErrorMsg('Gagal memutar foto.');
    }
  };

  const handleApplyCropAndParse = async () => {
    if (!originalImageUrl || isParsing) return;
    try {
      const cropped = await cropAndCompressImage(
        originalImageUrl,
        cropRect,
        highContrastOcr
      );
      setPreviewImageUrl(cropped.dataUrl);
      setPreviewMimeType(cropped.mimeType);
      setImageSizeInfo((prev) => ({
        originalBytes: prev?.originalBytes || cropped.byteSize,
        compressedBytes: cropped.byteSize,
      }));
      setIsCropped(true);
      setIsCropping(false);

      await runParseRequest(
        {
          fileName: selectedFileName || 'cropped-schedule.jpg',
          fileBase64: cropped.dataUrl,
          mimeType: cropped.mimeType,
        },
        'photo'
      );
    } catch {
      setErrorMsg('Gagal memotong (crop) foto schedule.');
    }
  };

  const handleResetCropAndParse = async () => {
    if (!originalImageUrl || isParsing) return;
    try {
      const restored = await cropAndCompressImage(
        originalImageUrl,
        undefined,
        highContrastOcr
      );
      setPreviewImageUrl(restored.dataUrl);
      setPreviewMimeType(restored.mimeType);
      setImageSizeInfo((prev) => ({
        originalBytes: prev?.originalBytes || restored.byteSize,
        compressedBytes: restored.byteSize,
      }));
      setIsCropped(false);
      setIsCropping(false);

      await runParseRequest(
        {
          fileName: selectedFileName || 'schedule.jpg',
          fileBase64: restored.dataUrl,
          mimeType: restored.mimeType,
        },
        'photo'
      );
    } catch {
      setErrorMsg('Gagal mereset crop foto.');
    }
  };

  const handleToggleHighContrastOcr = async () => {
    if (!originalImageUrl || isParsing) return;
    const nextContrast = !highContrastOcr;
    setHighContrastOcr(nextContrast);
    try {
      const reprocessed = await cropAndCompressImage(
        originalImageUrl,
        isCropped ? cropRect : undefined,
        nextContrast
      );
      setPreviewImageUrl(reprocessed.dataUrl);
      setPreviewMimeType(reprocessed.mimeType);
      setImageSizeInfo((prev) => ({
        originalBytes: prev?.originalBytes || reprocessed.byteSize,
        compressedBytes: reprocessed.byteSize,
      }));
      await runParseRequest(
        {
          fileName: selectedFileName || 'schedule.jpg',
          fileBase64: reprocessed.dataUrl,
          mimeType: reprocessed.mimeType,
        },
        'photo'
      );
    } catch {
      setErrorMsg('Gagal menerapkan mode kontras tinggi OCR.');
    }
  };

  const handleReparsePhoto = async () => {
    if (!previewImageUrl || isParsing) return;
    await runParseRequest(
      {
        fileName: selectedFileName || 'schedule.jpg',
        fileBase64: previewImageUrl,
        mimeType: previewMimeType,
      },
      'photo'
    );
  };

  const handleParseManualText = async () => {
    if (!manualText.trim()) {
      setErrorMsg('Tempelkan data schedule atau JSON terlebih dahulu atau pilih file/foto.');
      return;
    }
    setOriginalImageUrl('');
    setPreviewImageUrl('');
    setImageSizeInfo(null);
    setIsCropping(false);
    setIsCropped(false);
    setPhotoAiNote('');
    setOcrText('');
    setSelectedFileName('Teks / JSON Schedule Tempel');

    const directParsed = tryParseDirectJsonSchedule(
      manualText,
      activeOutletConfig,
      selectedDateKey
    );
    if (directParsed) {
      setErrorMsg('');
      setParsedSchedules(directParsed);
      return;
    }

    await runParseRequest(
      {
        textContent: manualText,
        fileName: 'pasted-schedule.txt',
      },
      'document'
    );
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
              Membaca otomatis setiap tanggal, jam masuk shift (mengabaikan kode seperti m96/m12, kode 0 = OFF), dan data OFF per divisi dari foto, JSON, Excel, CSV, atau PDF.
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
          {/* Supported Divisions & Code Rule Info */}
          <div className="rounded-md border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-950 space-y-1.5">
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
            <p className="text-[11px] text-indigo-900/90">
              Kode jadwal seperti <span className="font-mono font-semibold">m96</span> → jam masuk <span className="font-mono font-semibold">9.00</span>, <span className="font-mono font-semibold">m12</span> → <span className="font-mono font-semibold">12.00</span>, dan <span className="font-mono font-semibold">0 / O / OFF</span> otomatis dihitung sebagai <span className="font-semibold">OFF</span>.
            </p>
          </div>

          {/* File & Photo Upload Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isParsing) setIsDraggingOver(true);
            }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingOver(false);
              if (isParsing) return;
              const droppedFile = e.dataTransfer.files?.[0];
              if (droppedFile) {
                void processSelectedFile(droppedFile);
              }
            }}
            className={`rounded-lg border-2 border-dashed p-6 text-center space-y-3 transition-colors ${
              isDraggingOver
                ? 'border-teal-600 bg-teal-50/60'
                : 'border-slate-300 bg-slate-50/70'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.tsv,.txt,.json,.pdf,image/*,application/json"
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
              <FileJson className="h-6 w-6 text-sky-700" aria-hidden="true" />
              <FileSpreadsheet className="h-6 w-6 text-emerald-700" aria-hidden="true" />
              <FileText className="h-6 w-6 text-rose-700" aria-hidden="true" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 rounded bg-indigo-100/80 px-2 py-0.5 text-[11px] font-semibold text-indigo-900 mb-1.5">
                <Sparkles className="h-3 w-3 text-indigo-700" aria-hidden="true" />
                <span>OCR Foto Working Schedule Aktif</span>
              </div>
              <p className="text-sm font-semibold text-slate-900">
                Upload Foto Schedule, JSON, Excel, CSV, atau PDF
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Tarik &amp; lepas file/foto ke sini atau klik tombol di bawah. Foto otomatis diperkecil lalu dipindai oleh OCR untuk mengambil jam masuk, divisi, tanggal, dan OFF.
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
                    <span>
                      {parsingMode === 'photo'
                        ? 'OCR Foto Membaca Tabel...'
                        : 'Sedang Membaca Schedule...'}
                    </span>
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

          {/* Photo Preview & Crop Workspace */}
          {previewImageUrl && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-700 flex items-center gap-2">
                    <span>
                      {isCropping ? 'Crop Area Tabel Schedule' : 'Pratinjau Foto Schedule'}
                    </span>
                    {isCropped && !isCropping && (
                      <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                        Hasil Crop
                      </span>
                    )}
                  </div>
                  {imageSizeInfo && (
                    <div className="font-mono text-[11px] text-emerald-700">
                      Auto ukuran kecil: {formatFileSize(imageSizeInfo.compressedBytes)}
                      {imageSizeInfo.originalBytes > imageSizeInfo.compressedBytes && (
                        <span className="text-slate-500">
                          {' '}
                          (dari {formatFileSize(imageSizeInfo.originalBytes)})
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {!isCropping ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isParsing || !originalImageUrl}
                      onClick={handleStartCrop}
                      className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Crop className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
                      <span>Crop Foto</span>
                    </button>
                    <button
                      type="button"
                      disabled={isParsing || !originalImageUrl}
                      onClick={() => void handleToggleHighContrastOcr()}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50 transition-colors cursor-pointer ${
                        highContrastOcr
                          ? 'border-amber-300 bg-amber-50 text-amber-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                      title="Tingkatkan ketajaman teks foto untuk pembacaan OCR yang lebih jelas"
                    >
                      <span>{highContrastOcr ? 'OCR Tajam: ON' : 'OCR Tajam'}</span>
                    </button>
                    {isCropped && (
                      <button
                        type="button"
                        disabled={isParsing}
                        onClick={() => void handleResetCropAndParse()}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reset Crop</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isParsing}
                      onClick={() => void handleReparsePhoto()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-teal-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Jalankan OCR</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isParsing}
                      onClick={() => void handleRotateOriginal()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Putar 90°</span>
                    </button>
                    <button
                      type="button"
                      disabled={isParsing}
                      onClick={() => setIsCropping(false)}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={isParsing}
                      onClick={() => void handleApplyCropAndParse()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Terapkan Crop &amp; Baca</span>
                    </button>
                  </div>
                )}
              </div>

              {isCropping && originalImageUrl ? (
                <div className="space-y-2">
                  <p className="text-[11px] text-slate-600">
                    Geser kotak atau tarik sudut/tepi biru untuk memfokuskan area tabel jadwal, lalu klik <span className="font-semibold text-teal-800">Terapkan Crop &amp; Baca</span>.
                  </p>
                  <div className="flex justify-center rounded-md bg-slate-900 p-3 overflow-hidden">
                    <div
                      ref={cropContainerRef}
                      onPointerMove={handleCropPointerMove}
                      onPointerUp={handleCropPointerUp}
                      onPointerCancel={handleCropPointerUp}
                      className="relative inline-block max-w-full select-none touch-none overflow-hidden"
                    >
                      <img
                        src={originalImageUrl}
                        alt="Area crop foto schedule"
                        draggable={false}
                        className="block max-h-80 w-auto max-w-full object-contain pointer-events-none"
                      />

                      {/* Crop Selection Box */}
                      <div
                        onPointerDown={(e) => handleCropPointerDown('move', e)}
                        style={{
                          left: `${cropRect.x * 100}%`,
                          top: `${cropRect.y * 100}%`,
                          width: `${cropRect.width * 100}%`,
                          height: `${cropRect.height * 100}%`,
                        }}
                        className="absolute border-2 border-teal-400 shadow-[0_0_0_9999px_rgba(15,23,42,0.62)] cursor-move"
                      >
                        {/* Rule-of-thirds guides */}
                        <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                          <div className="border-r border-b border-white/25" />
                          <div className="border-r border-b border-white/25" />
                          <div className="border-b border-white/25" />
                          <div className="border-r border-b border-white/25" />
                          <div className="border-r border-b border-white/25" />
                          <div className="border-b border-white/25" />
                          <div className="border-r border-white/25" />
                          <div className="border-r border-white/25" />
                          <div />
                        </div>

                        {/* Corner Handles */}
                        <button
                          type="button"
                          aria-label="Ubah ukuran sudut kiri atas"
                          onPointerDown={(e) => handleCropPointerDown('nw', e)}
                          className="absolute -left-2 -top-2 h-4 w-4 rounded-sm border-2 border-teal-700 bg-white cursor-nwse-resize"
                        />
                        <button
                          type="button"
                          aria-label="Ubah ukuran sudut kanan atas"
                          onPointerDown={(e) => handleCropPointerDown('ne', e)}
                          className="absolute -right-2 -top-2 h-4 w-4 rounded-sm border-2 border-teal-700 bg-white cursor-nesw-resize"
                        />
                        <button
                          type="button"
                          aria-label="Ubah ukuran sudut kiri bawah"
                          onPointerDown={(e) => handleCropPointerDown('sw', e)}
                          className="absolute -bottom-2 -left-2 h-4 w-4 rounded-sm border-2 border-teal-700 bg-white cursor-nesw-resize"
                        />
                        <button
                          type="button"
                          aria-label="Ubah ukuran sudut kanan bawah"
                          onPointerDown={(e) => handleCropPointerDown('se', e)}
                          className="absolute -bottom-2 -right-2 h-4 w-4 rounded-sm border-2 border-teal-700 bg-white cursor-nwse-resize"
                        />

                        {/* Edge Handles */}
                        <button
                          type="button"
                          aria-label="Ubah ukuran tepi atas"
                          onPointerDown={(e) => handleCropPointerDown('n', e)}
                          className="absolute left-1/2 -top-1.5 -translate-x-1/2 h-3 w-6 rounded-sm border border-teal-700 bg-white cursor-ns-resize"
                        />
                        <button
                          type="button"
                          aria-label="Ubah ukuran tepi bawah"
                          onPointerDown={(e) => handleCropPointerDown('s', e)}
                          className="absolute left-1/2 -bottom-1.5 -translate-x-1/2 h-3 w-6 rounded-sm border border-teal-700 bg-white cursor-ns-resize"
                        />
                        <button
                          type="button"
                          aria-label="Ubah ukuran tepi kiri"
                          onPointerDown={(e) => handleCropPointerDown('w', e)}
                          className="absolute top-1/2 -left-1.5 -translate-y-1/2 h-6 w-3 rounded-sm border border-teal-700 bg-white cursor-ew-resize"
                        />
                        <button
                          type="button"
                          aria-label="Ubah ukuran tepi kanan"
                          onPointerDown={(e) => handleCropPointerDown('e', e)}
                          className="absolute top-1/2 -right-1.5 -translate-y-1/2 h-6 w-3 rounded-sm border border-teal-700 bg-white cursor-ew-resize"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <img
                  src={previewImageUrl}
                  alt="Pratinjau foto schedule yang diunggah"
                  className="max-h-56 w-auto mx-auto rounded border border-slate-200 object-contain bg-white"
                />
              )}
            </div>
          )}

          {/* Optional Paste Text / JSON Area */}
          {parsedSchedules.length === 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="upload-paste-text"
                  className="text-xs font-semibold text-slate-700"
                >
                  Atau Tempel Data JSON / Tabel / Teks Schedule Langsung:
                </label>
                <button
                  type="button"
                  disabled={isParsing || !manualText.trim()}
                  onClick={() => void handleParseManualText()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Baca Data / JSON</span>
                </button>
              </div>
              <textarea
                id="upload-paste-text"
                rows={4}
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                placeholder="Tempel JSON schedule atau salinan tabel dari Excel / Google Sheets / catatan jadwal..."
                className="w-full rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-700 focus:bg-white focus:outline-none"
              />
            </div>
          )}

          {/* Photo AI & OCR Output Note */}
          {(photoAiNote || ocrText) && (
            <div className="rounded-md border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-950 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <span className="font-semibold">OCR Foto:</span>{' '}
                    {photoAiNote || 'Tabel jadwal berhasil dipindai.'}
                  </span>
                </div>
                {ocrText && (
                  <button
                    type="button"
                    onClick={() => setShowOcrText((prev) => !prev)}
                    className="text-[11px] font-semibold text-indigo-800 hover:underline cursor-pointer shrink-0"
                  >
                    {showOcrText ? 'Sembunyikan Teks OCR' : 'Lihat Hasil OCR Tabel'}
                  </button>
                )}
              </div>

              {showOcrText && ocrText && (
                <pre className="max-h-40 overflow-auto rounded border border-indigo-200 bg-white p-2.5 font-mono text-[11px] leading-relaxed text-slate-800 whitespace-pre-wrap">
                  {ocrText}
                </pre>
              )}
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
