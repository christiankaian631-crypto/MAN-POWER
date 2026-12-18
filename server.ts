import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const SCHEDULE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    detectedOutlet: { type: 'string' },
    schedules: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          dateKey: {
            type: 'string',
            description: 'Tanggal format YYYY-MM-DD',
          },
          shifts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                startTime: {
                  type: 'string',
                  description: 'Jam masuk shift, misal 9.00, 11.00, 12.00',
                },
                endTime: {
                  type: 'string',
                  description: 'Jam pulang shift, misal 17.00, 19.00, 20.00',
                },
                label: {
                  type: 'string',
                  description: 'Nama gelombang shift, misal Opening, Mid Shift, Peak & Closing',
                },
                roles: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      role: {
                        type: 'string',
                        enum: [
                          'Leader',
                          'Greeter',
                          'Cashier',
                          'Food Checker',
                          'Waiter',
                          'Casual',
                        ],
                      },
                      count: { type: 'integer' },
                      isCasual: { type: 'boolean' },
                    },
                    required: ['role', 'count', 'isCasual'],
                  },
                },
              },
              required: ['startTime', 'endTime', 'label', 'roles'],
            },
          },
          divisionDeductions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                division: {
                  type: 'string',
                  enum: [
                    'Leader',
                    'Greeter',
                    'Cashier',
                    'Food Checker',
                    'Waiter',
                  ],
                },
                off: { type: 'integer' },
                sick: { type: 'integer' },
              },
              required: ['division', 'off', 'sick'],
            },
          },
          notes: { type: 'string' },
        },
        required: ['dateKey', 'shifts', 'divisionDeductions'],
      },
    },
  },
  required: ['schedules'],
};

const PHOTO_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    detectedOutlet: { type: 'string' },
    photoQualityNote: {
      type: 'string',
      description:
        'Ringkasan singkat keterbacaan OCR foto atau rentang tanggal yang terbaca (Bahasa Indonesia)',
    },
    ocrExtractedTable: {
      type: 'string',
      description:
        'Hasil OCR mentah tabel dari foto (daftar header tanggal dan baris divisi beserta kode jam/OFF tiap kolom, tanpa nama staff)',
    },
    schedules: SCHEDULE_RESPONSE_SCHEMA.properties.schedules,
  },
  required: ['ocrExtractedTable', 'schedules'],
};

const PHOTO_VISION_SYSTEM_INSTRUCTION = `Anda adalah mesin OCR & Parser Jadwal Kerja (Working Schedule / Roster) khusus untuk FOTO jadwal restoran/outlet F&B.
Input Anda adalah FOTO tabel jadwal kerja (kertas roster cetak, papan jadwal, foto monitor Excel/Sheets, atau screenshot HP).

PROSES OCR 2 TAHAP YANG WAJIB DILAKUKAN:

TAHAP 1 — EKSTRAKSI OCR TABEL ("ocrExtractedTable"):
- Baca seluruh teks dan angka yang terlihat di foto menggunakan OCR secara teliti dari kiri ke kanan, baris demi baris:
  1. Deteksi baris header TANGGAL di atas tabel (misal: 1, 2, 3... atau 09/01, 10/01, atau Senin 9 Jan, dst).
  2. Deteksi setiap baris staff dan DIVISI-nya (perhatikan sel tergabung/merged cell seperti LEADER, GREETER, CASHIER, FOOD CHECKER, WAITER, CASUAL/DW yang berlaku untuk baris-baris di bawahnya).
  3. Untuk setiap baris, baca nilai sel pada masing-masing kolom tanggal tanpa menggeser kolom (misal: "Leader | Baris 1: 9=m96, 10=0, 11=m12 ...").
  4. Tulis ringkasan hasil pembacaan OCR tabel tersebut ke field "ocrExtractedTable" (jangan tulis nama pribadi staff, cukup nomor baris & divisinya).

TAHAP 2 — KONVERSI HASIL OCR KE WORKING SCHEDULE ("schedules"):
Dari hasil OCR pada Tahap 1, hitung data yang dibutuhkan untuk Working Schedule per tanggal ("YYYY-MM-DD"):
1. FOKUS HANYA PADA JAM MASUK DARI KODE SCHEDULE (ABAIKAN KODE UNIK):
   - JANGAN terpaku pada awalan/akhiran kode schedule (contoh: "m96", "m12", "M9", "P9", "S12", "C11", dll).
   - Ambil HANYA JAM MASUK-nya dalam format titik standar:
     * "m96", "M96", "m9", "M9", "P9", "09", "9" -> startTime "9.00" (endTime "17.00" jika jam pulang tidak tertulis).
     * "m12", "M12", "S12", "12" -> startTime "12.00" (endTime "20.00" jika jam pulang tidak tertulis).
     * "m10", "M10", "10" -> startTime "10.00" (endTime "18.00").
     * "m11", "M11", "11" -> startTime "11.00" (endTime "19.00").
     * "m13", "m14", "m15" -> startTime "13.00", "14.00", "15.00" (+8 jam).
   - Field "startTime" HARUS selalu jam masuk angka (misal "9.00", "12.00"), TIDAK PERNAH kode mentah seperti "m96".
   - Gabungkan semua orang pada tanggal dan jam masuk yang sama ke dalam 1 gelombang shift.
2. NAMA STAFF TIDAK DIPERLUKAN — HANYA HITUNG JUMLAH MAN POWER (integer) untuk 6 divisi ini:
   - "Leader" (isCasual: false) -> Leader, Captain, Floor Leader, Shift Leader, SPV, MOD
   - "Greeter" (isCasual: false) -> Greeter, Host, Hostess, Receptionist
   - "Cashier" (isCasual: false) -> Cashier, Kasir
   - "Food Checker" (isCasual: false) -> Food Checker, Checker, FC, Expediter
   - "Waiter" (isCasual: false) -> Waiter, Waitress, Server, Service
   - "Casual" (isCasual: true) -> Casual, DW, Daily Worker, Part Time, Trainee Casual
3. DETEKSI OFF / LIBUR & SICK / SAKIT DARI HASIL OCR:
   - Sel berisi "0" (angka nol), "O", "OFF", "DO", "L", "LIBUR", "X", "CT", "CUTI", atau "AL": JANGAN masukkan ke shift kerja; hitung per divisi ke "divisionDeductions.off".
   - Sel berisi "S", "SICK", "SAKIT", atau "SKT": hitung per divisi ke "divisionDeductions.sick".
4. TANGGAL:
   - Gunakan bulan & tahun dari tanggal acuan jika foto hanya menampilkan angka tanggal (1, 2, 3...).
5. CATATAN OCR ("photoQualityNote"):
   - Jelaskan singkat rentang tanggal yang terbaca oleh OCR dan status kejernihan foto.`;

const SYSTEM_INSTRUCTION = `Anda adalah parser jadwal kerja (Working Schedule / Roster) restoran/outlet F&B.
Tugas Anda adalah membaca data jadwal dari file JSON, spreadsheet, PDF, atau teks dan mengonversinya menjadi JSON jadwal harian terstruktur.

ATURAN WAJIB:
1. FOKUS HANYA PADA JAM MASUK DARI KODE SCHEDULE (ABAIKAN KODE UNIK):
   - JANGAN terpaku atau bingung dengan huruf awalan/akhiran kode jadwal seperti "m96", "m12", "M9", "P9", "S12", "C11", "M10", "0", dll.
   - Fokus HANYA pada JAM MASUK dari kode tersebut dan ubah ke format jam titik standar (misal "9.00", "10.00", "11.00", "12.00", "13.00", "14.00"):
     * Kode seperti "m96", "M96", "m9", "M9", "P9", "09" -> jam masuk "9.00" (jam pulang default "17.00" jika tidak tertulis).
     * Kode seperti "m12", "M12", "S12", "12" -> jam masuk "12.00" (jam pulang default "20.00" jika tidak tertulis).
     * Kode seperti "m10", "M10", "10" -> jam masuk "10.00" (jam pulang default "18.00").
     * Kode seperti "m11", "M11", "11" -> jam masuk "11.00" (jam pulang default "19.00").
     * Kode seperti "m13", "m14", "m15" -> jam masuk "13.00", "14.00", "15.00" (jam pulang +8 jam).
   - JANGAN pernah menulis kode mentah seperti "m96" atau "m12" di field "startTime". Field "startTime" HARUS selalu jam masuk angka (contoh "9.00", "12.00").
   - Gabungkan semua orang pada tanggal dan jam masuk yang sama ke dalam 1 gelombang shift yang sama.
2. KODE OFF / LIBUR & SICK / SAKIT PER DIVISI PER TANGGAL:
   - Kode "0" (angka nol), "O", "OFF", "DO", "L", "LIBUR", "X", "CT", "CUTI", "AL" berarti LIBUR/OFF. JANGAN masukkan ke shift kerja; hitung jumlahnya per divisi ke field "off" dalam "divisionDeductions".
   - Kode "S", "SICK", "SAKIT", "SKT" berarti SAKIT. Hitung jumlahnya per divisi ke field "sick" dalam "divisionDeductions".
3. NAMA STAFF TIDAK DIPERLUKAN:
   - Hanya hitung JUMLAH MAN POWER (integer) untuk setiap divisi.
4. KATEGORI DIVISI (HANYA 6 KATEGORI INI):
   - "Leader" (isCasual: false) -> Leader, Captain, Floor Leader, Shift Leader, SPV, MOD
   - "Greeter" (isCasual: false) -> Greeter, Host, Hostess, Receptionist
   - "Cashier" (isCasual: false) -> Cashier, Kasir
   - "Food Checker" (isCasual: false) -> Food Checker, Checker, FC, Expediter
   - "Waiter" (isCasual: false) -> Waiter, Waitress, Server, Service
   - "Casual" (isCasual: true) -> Casual, DW, Daily Worker, Part Time, Trainee Casual
5. TANGGAL:
   - Keluarkan "dateKey" dalam format ketat "YYYY-MM-DD" untuk setiap tanggal yang ditemukan.
   - Jika dokumen hanya menampilkan angka tanggal (misal 1, 2, 3... atau 9, 10, 11) tanpa bulan/tahun, gunakan bulan & tahun dari tanggal acuan pada prompt.`;

function extractInteractionText(interaction: unknown): string {
  const obj = interaction as {
    output_text?: unknown;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };

  if (typeof obj?.output_text === 'string' && obj.output_text.trim().length > 0) {
    return obj.output_text.trim();
  }

  if (Array.isArray(obj?.steps)) {
    const chunks: string[] = [];
    for (const step of obj.steps) {
      if (Array.isArray(step?.content)) {
        for (const block of step.content) {
          if (block?.type === 'text' && typeof block.text === 'string') {
            chunks.push(block.text);
          }
        }
      }
    }
    const joined = chunks.join('').trim();
    if (joined) return joined;
  }

  return '';
}

function parseJsonFromModelText(rawText: string): unknown {
  let cleaned = rawText.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    const firstBracket = cleaned.indexOf('[');
    const lastBracket = cleaned.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      const arr = JSON.parse(cleaned.slice(firstBracket, lastBracket + 1));
      return { schedules: Array.isArray(arr) ? arr : [] };
    }
    throw new Error('Hasil pembacaan tidak berbentuk JSON yang valid.');
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err && typeof err === 'object' && 'status' in err) {
        const statusErr = err as { status?: number; message?: string };
        return res.status(statusErr.status || 400).json({
          error:
            statusErr.status === 413
              ? 'Ukuran foto/file terlalu besar (maksimal 25MB). Coba perkecil atau kompres foto terlebih dahulu.'
              : statusErr.message || 'Permintaan tidak valid.',
        });
      }
      return next(err);
    }
  );

  // Dedicated AI Vision OCR endpoint specifically for photo schedule uploads
  app.post('/api/parse-schedule-photo', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error:
            'GEMINI_API_KEY belum tersedia di server. Silakan periksa Settings > Secrets.',
        });
      }

      const {
        fileName,
        fileBase64,
        mimeType,
        fallbackDateKey,
        outletName,
      } = req.body || {};

      if (!fileBase64) {
        return res.status(400).json({
          error: 'Silakan unggah atau ambil foto schedule terlebih dahulu.',
        });
      }

      const cleanBase64 = String(fileBase64).replace(/^data:[^;]+;base64,/, '');
      const rawMime = String(mimeType || 'image/jpeg').toLowerCase();
      const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;

      if (!normalizedMime.startsWith('image/')) {
        return res.status(400).json({
          error: 'Endpoint OCR Foto hanya menerima format gambar/foto.',
        });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const photoPrompt = [
        `Outlet target: ${outletName || 'OUTLET'}`,
        `Tanggal acuan (jika bulan/tahun tidak tertulis di foto): ${fallbackDateKey || '2027-01-09'}`,
        fileName ? `Nama foto: ${fileName}` : '',
        'Jalankan OCR penuh pada foto tabel working schedule ini:',
        '1) Transkrip isi tabel per tanggal & divisi ke field ocrExtractedTable.',
        '2) Hitung jumlah man power per jam masuk shift (abaikan kode unik seperti m96/m12, ambil jam masuknya 9.00/12.00) dan jumlah OFF (kode 0/O/OFF) per divisi (Leader, Greeter, Cashier, Food Checker, Waiter, Casual) ke field schedules. Nama staff tidak perlu diambil.',
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: [
          {
            type: 'image',
            mime_type: normalizedMime,
            data: cleanBase64,
          },
          {
            type: 'text',
            text: photoPrompt,
          },
        ],
        system_instruction: PHOTO_VISION_SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: 'high' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: PHOTO_RESPONSE_SCHEMA,
        },
      });

      const rawOutput = extractInteractionText(interaction);
      if (!rawOutput) {
        return res.status(502).json({
          error:
            'OCR Foto tidak berhasil membaca tabel jadwal. Coba gunakan fitur Crop Foto untuk memfokuskan area tabel jadwal.',
        });
      }

      const parsed = parseJsonFromModelText(rawOutput) as {
        detectedOutlet?: string;
        photoQualityNote?: string;
        ocrExtractedTable?: string;
        schedules?: unknown[];
      };

      return res.json({
        detectedOutlet: parsed?.detectedOutlet || '',
        photoQualityNote: parsed?.photoQualityNote || '',
        ocrText: parsed?.ocrExtractedTable || '',
        schedules: Array.isArray(parsed?.schedules) ? parsed.schedules : [],
      });
    } catch (err) {
      console.error('Error parsing photo schedule:', err);
      const message =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat membaca foto jadwal.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/parse-schedule', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error:
            'GEMINI_API_KEY belum tersedia di server. Silakan periksa Settings > Secrets.',
        });
      }

      const {
        textContent,
        fileName,
        fileBase64,
        mimeType,
        fallbackDateKey,
        outletName,
      } = req.body || {};

      if (!textContent && !fileBase64) {
        return res.status(400).json({
          error: 'Silakan unggah foto/file jadwal atau isi data jadwal terlebih dahulu.',
        });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const instructionPrompt = [
        `Outlet target: ${outletName || 'OUTLET'}`,
        `Tanggal acuan (jika bulan/tahun tidak tertulis di foto/file): ${fallbackDateKey || '2027-01-09'}`,
        fileName ? `Nama file: ${fileName}` : '',
        'Ekstrak seluruh tanggal working schedule beserta jumlah man power per jam masuk shift dan data OFF/SICK per divisi (Leader, Greeter, Cashier, Food Checker, Waiter, Casual).',
        'Abaikan detail kode unik seperti m96/m12/dll, cukup fokus ambil JAM MASUK-nya (misal m96 -> 9.00, m12 -> 12.00) dan kode 0/O/OFF dihitung sebagai OFF. Nama staff tidak perlu diambil.',
        textContent ? `\n--- ISI DATA JADWAL ---\n${String(textContent).slice(0, 120000)}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const inputPayload: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
      > = [];

      if (fileBase64 && mimeType) {
        const cleanBase64 = String(fileBase64).replace(/^data:[^;]+;base64,/, '');
        const normalizedMime =
          String(mimeType).toLowerCase() === 'image/jpg'
            ? 'image/jpeg'
            : String(mimeType).toLowerCase();

        if (normalizedMime.startsWith('image/')) {
          inputPayload.push({
            type: 'image',
            mime_type: normalizedMime,
            data: cleanBase64,
          });
        } else if (normalizedMime === 'application/pdf') {
          inputPayload.push({
            type: 'document',
            mime_type: 'application/pdf',
            data: cleanBase64,
          });
        }
      }

      inputPayload.push({
        type: 'text',
        text: instructionPrompt,
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: inputPayload.length === 1 ? instructionPrompt : inputPayload,
        system_instruction: SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: 'medium' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SCHEDULE_RESPONSE_SCHEMA,
        },
      });

      const rawOutput = extractInteractionText(interaction);
      if (!rawOutput) {
        return res.status(502).json({
          error: 'Foto/file tidak menghasilkan data jadwal. Pastikan tulisan pada foto terlihat jelas.',
        });
      }

      const parsed = parseJsonFromModelText(rawOutput) as {
        detectedOutlet?: string;
        schedules?: unknown[];
      };

      return res.json({
        detectedOutlet: parsed?.detectedOutlet || '',
        schedules: Array.isArray(parsed?.schedules) ? parsed.schedules : [],
      });
    } catch (err) {
      console.error('Error parsing uploaded schedule:', err);
      const message =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat membaca jadwal.';
      return res.status(500).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Justus ShiftDesk server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
