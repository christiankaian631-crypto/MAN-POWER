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

const SYSTEM_INSTRUCTION = `Anda adalah parser jadwal kerja (Working Schedule / Roster) restoran/outlet F&B.
Tugas Anda adalah membaca data jadwal dari file spreadsheet, PDF, FOTO jadwal (foto kertas roster, foto layar, screenshot Excel/WA), atau teks dan mengonversinya menjadi daftar jadwal harian terstruktur.

ATURAN WAJIB:
1. Jika input berupa FOTO/GAMBAR atau PDF jadwal: baca teliti setiap baris divisi/karyawan, kolom tanggal, jam shift, dan tanda OFF/Libur meski foto agak miring atau pencahayaan kurang merata.
2. NAMA STAFF TIDAK DIPERLUKAN. Hanya hitung JUMLAH MAN POWER (integer) untuk setiap posisi/divisi.
3. Kelompokkan seluruh posisi/divisi HANYA ke dalam 6 kategori berikut:
   - "Leader" (isCasual: false) -> mencakup Leader, Captain, Floor Leader, Shift Leader, SPV, MOD
   - "Greeter" (isCasual: false) -> mencakup Greeter, Host, Hostess, Receptionist
   - "Cashier" (isCasual: false) -> mencakup Cashier, Kasir
   - "Food Checker" (isCasual: false) -> mencakup Food Checker, Checker, FC, Expediter
   - "Waiter" (isCasual: false) -> mencakup Waiter, Waitress, Server, Service
   - "Casual" (isCasual: true) -> mencakup Casual, DW, Daily Worker, Part Time, Trainee Casual
   (Jika ada posisi non-casual lain yang sangat mirip dengan salah satu di atas, petakan ke divisi yang paling sesuai dari 5 divisi tetap di atas.)
4. DATA OFF & SICK PER DIVISI PER TANGGAL:
   - Jika pada tanggal tertentu ada karyawan yang bertanda OFF / O / DO / Day Off / Libur / L / Cuti / AL, JANGAN masukkan ke dalam shift kerja; hitung jumlahnya per divisi ke dalam array "divisionDeductions" pada field "off".
   - Jika bertanda S / SICK / Sakit, hitung jumlahnya ke field "sick" per divisi.
   - Pastikan setiap divisi yang memiliki OFF atau SICK tercatat di "divisionDeductions" (boleh juga cantumkan divisi dengan off: 0, sick: 0 atau hanya yang > 0).
5. SHIFT KERJA PER TANGGAL:
   - Kelompokkan berdasarkan jam masuk shift (format titik, misal "9.00", "10.00", "11.00", "12.00", "14.00").
   - Jika jadwal hanya memakai kode shift (misal P/Pagi/Opening -> "9.00"-"17.00", M/Mid -> "11.00"-"19.00", S/Siang/Closing -> "12.00"-"20.00" atau "14.00"-"22.00"), gunakan jam sesuai legenda pada dokumen atau standar tersebut.
   - Hitung jumlah orang per divisi di tiap gelombang shift. Jangan masukkan baris dengan count <= 0.
6. TANGGAL:
   - Keluarkan "dateKey" dalam format ketat "YYYY-MM-DD" untuk setiap tanggal yang ditemukan.
   - Jika dokumen hanya mencantumkan angka tanggal (misal 1, 2, 3...) tanpa bulan/tahun lengkap, gunakan bulan & tahun dari tanggal acuan yang diberikan pada prompt.`;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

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
          error: 'Silakan unggah file jadwal atau isi data jadwal terlebih dahulu.',
        });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const instructionPrompt = [
        `Outlet target: ${outletName || 'OUTLET'}`,
        `Tanggal acuan (jika bulan/tahun tidak tertulis di file): ${fallbackDateKey || '2027-01-09'}`,
        fileName ? `Nama file: ${fileName}` : '',
        'Ekstrak seluruh tanggal working schedule beserta jumlah man power per shift dan data OFF/SICK per divisi (Leader, Greeter, Cashier, Food Checker, Waiter, Casual). Nama staff tidak perlu diambil.',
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
        if (String(mimeType).startsWith('image/')) {
          inputPayload.push({
            type: 'image',
            mime_type: String(mimeType),
            data: cleanBase64,
          });
        } else if (String(mimeType) === 'application/pdf') {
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

      const rawOutput = interaction.output_text?.trim();
      if (!rawOutput) {
        return res.status(502).json({
          error: 'Model tidak mengembalikan hasil pembacaan jadwal.',
        });
      }

      const parsed = JSON.parse(rawOutput);
      return res.json(parsed);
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
