import { useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { OutletConfig, OutletId, ScheduleData } from '../types/schedule';
import {
  computeScheduleMetrics,
  parseWhatsAppSchedule,
} from '../utils/scheduleDefaults';

interface ImportWaTextViewProps {
  selectedDateKey: string;
  selectedOutletId: OutletId;
  outletConfigs: Record<OutletId, OutletConfig>;
  onApplyParsedSchedule: (parsed: ScheduleData) => void;
}

const SAMPLE_WA_TEXT = `*WORKING SCHEDULE*
9 Jan 2027 / Sabtu
*STAFF IN CHARGE* : 10
*STAFF DAY OFF* : - 
*CASUAL* : 4
*TOTAL MP* : 14

*SH THE BARN*
*9.00 : 3 Orang*
- 1 Leader
- 1 Greeter
- *1 Casual*

*11.00 : 5 orang*
- 1 Cashier
- 1 Food Checker
- 2 Waiter
- *1 Casual*

*12.00 : 6 orang*
- 1 Leader
- 1 Cashier
- 1 Greeter
- 1 Waiter
- *2 Casual*`;

export function ImportWaTextView({
  selectedDateKey,
  selectedOutletId,
  outletConfigs,
  onApplyParsedSchedule,
}: ImportWaTextViewProps) {
  const [rawInput, setRawInput] = useState(SAMPLE_WA_TEXT);
  const parsed = parseWhatsAppSchedule(
    rawInput,
    selectedDateKey,
    selectedOutletId,
    outletConfigs
  );
  const activeOutletName =
    outletConfigs[selectedOutletId]?.outletName || selectedOutletId;
  const lockedParsed: ScheduleData | null = parsed
    ? {
        ...parsed,
        outletId: selectedOutletId,
        outlet: activeOutletName,
      }
    : null;
  const isDifferentOutletInText =
    Boolean(parsed) && parsed?.outletId !== selectedOutletId;
  const parsedMetrics = lockedParsed ? computeScheduleMetrics(lockedParsed) : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      {/* Input Column */}
      <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Impor dari Teks WhatsApp
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Tempel teks jadwal WA untuk diterapkan ke outlet terkunci: {activeOutletName}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRawInput(SAMPLE_WA_TEXT)}
            className="text-xs font-medium text-teal-800 hover:underline whitespace-nowrap cursor-pointer"
          >
            Muat Contoh
          </button>
        </div>

        <div className="p-5">
          <textarea
            aria-label="Teks Working Schedule WhatsApp"
            rows={18}
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder="Tempel teks jadwal kerja WhatsApp di sini..."
            className="w-full rounded-md border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-800 focus:border-teal-700 focus:bg-white focus:outline-none"
          />
        </div>
      </section>

      {/* Live Parse Preview Column */}
      <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Hasil Pembacaan Jadwal
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Pratinjau struktur tabel sebelum diterapkan ke tanggal {selectedDateKey} ({activeOutletName})
            </p>
          </div>
        </div>

        <div className="p-5">
          {lockedParsed && parsedMetrics ? (
            <div className="space-y-4">
              {isDifferentOutletInText && (
                <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Teks WA menyebut <strong>{parsed?.outlet}</strong>, namun sesi Anda terkunci pada{' '}
                  <strong>{activeOutletName}</strong> sehingga data hanya diterapkan ke {activeOutletName}.
                </div>
              )}

              <div className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                <CheckCircle2
                  className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <span className="font-semibold">
                    {lockedParsed.outlet} · {lockedParsed.dateLabel}
                  </span>
                  <div className="mt-0.5 font-mono tabular-nums text-emerald-800">
                    {parsedMetrics.staffInCharge} Staff +{' '}
                    {parsedMetrics.casualCount} Casual = {parsedMetrics.totalMp}{' '}
                    Total MP ({lockedParsed.shifts.length} gelombang)
                  </div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-md overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2 px-3">Shift</th>
                      <th className="py-2 px-3">Divisi / Posisi</th>
                      <th className="py-2 px-3">Kategori</th>
                      <th className="py-2 px-3 text-right">MP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {lockedParsed.shifts.flatMap((shift) =>
                      shift.roles.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2 px-3 font-mono tabular-nums font-medium text-slate-700">
                            {shift.startTime}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-900">
                            {r.role}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={
                                r.isCasual
                                  ? 'text-amber-700 font-medium'
                                  : 'text-slate-500'
                              }
                            >
                              {r.isCasual ? 'Casual' : 'Staff'}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {r.count}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                onClick={() => onApplyParsedSchedule(lockedParsed)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors cursor-pointer"
              >
                <span>Terapkan ke {lockedParsed.outlet}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <AlertCircle
                className="h-4 w-4 text-amber-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">
                  Format gelombang shift belum terdeteksi
                </p>
                <p className="mt-1 text-amber-800">
                  Pastikan terdapat baris jam seperti{' '}
                  <code className="font-mono">*9.00 : 3 Orang*</code> diikuti
                  baris posisi diawali tanda hubung seperti{' '}
                  <code className="font-mono">- 1 Leader</code>.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
