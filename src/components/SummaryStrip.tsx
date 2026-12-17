import { Minus, Plus } from 'lucide-react';
import { OutletConfig, ScheduleData } from '../types/schedule';
import {
  MIN_CASUAL_COUNT,
  computeOutletQuotaMetrics,
  computeScheduleMetrics,
  evaluateDivisionFulfillment,
} from '../utils/scheduleDefaults';

interface SummaryStripProps {
  schedule: ScheduleData;
  outletConfig: OutletConfig;
  onUpdateField: (
    field: 'outlet' | 'dateLabel' | 'staffDayOff' | 'staffSick' | 'notes',
    value: string
  ) => void;
  onUpdateDeductionCount: (type: 'off' | 'sick', nextValue: number) => void;
  onAutoAdjustCasualBackup: () => void;
}

export function SummaryStrip({
  schedule,
  outletConfig,
  onUpdateField,
  onUpdateDeductionCount,
  onAutoAdjustCasualBackup,
}: SummaryStripProps) {
  const metrics = computeScheduleMetrics(schedule);
  const quota = computeOutletQuotaMetrics(outletConfig, schedule);
  const validation = evaluateDivisionFulfillment(outletConfig, schedule);

  const neededCasualForScheduled = Math.max(
    MIN_CASUAL_COUNT,
    quota.minOutletMp - metrics.staffInCharge
  );
  const missingCasualToAdd = Math.max(
    0,
    neededCasualForScheduled - metrics.casualCount,
    quota.minOutletMp - metrics.totalMp
  );

  const staffExceeded = metrics.staffInCharge > quota.effectiveStaffTarget;
  const staffUnder = metrics.staffInCharge < quota.effectiveStaffTarget;

  return (
    <section
      aria-label="Ringkasan Manpower, Pengurang OFF/SICK, dan Casual Backup"
      className="border border-slate-200 bg-white rounded-lg overflow-hidden"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        {/* 1. Outlet & Tanggal */}
        <div className="p-4 sm:col-span-2 lg:col-span-1">
          <label
            htmlFor="summary-outlet"
            className="block text-xs font-medium text-slate-500 mb-1"
          >
            Outlet Terpilih
          </label>
          <input
            id="summary-outlet"
            type="text"
            value={schedule.outlet}
            onChange={(e) => onUpdateField('outlet', e.target.value)}
            className="w-full font-display text-base font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-teal-700 focus:outline-none py-0.5 transition-colors"
            placeholder="Nama Outlet"
          />
          <input
            aria-label="Tanggal dan Hari"
            type="text"
            value={schedule.dateLabel}
            onChange={(e) => onUpdateField('dateLabel', e.target.value)}
            className="w-full mt-1 text-xs text-slate-600 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-teal-700 focus:outline-none py-0.5 transition-colors"
            placeholder="Tanggal / Hari"
          />
        </div>

        {/* 2. Staff In Charge */}
        <div className="p-4 flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">
            Staff In Charge
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className={`font-mono tabular-nums text-2xl font-bold ${
                staffExceeded ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {metrics.staffInCharge}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              / {quota.effectiveStaffTarget} Efektif
            </span>
          </div>
          <div className="mt-1 space-y-0.5">
            <div className="text-[11px] font-mono tabular-nums text-slate-500">
              Kuota {quota.staffTarget} − {quota.totalDeductions} (Off/Sick)
            </div>
            <div
              className={`text-[11px] font-semibold ${
                staffExceeded
                  ? 'text-rose-700'
                  : staffUnder
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            >
              {staffExceeded
                ? `MP Habis / Melebihi (+${metrics.staffInCharge - quota.effectiveStaffTarget})`
                : staffUnder
                  ? `Belum terpenuhi (kurang ${quota.effectiveStaffTarget - metrics.staffInCharge})`
                  : 'Terpenuhi sesuai efektif'}
            </div>
          </div>
        </div>

        {/* 3. Pengurang: OFF & SICK */}
        <div className="p-4 flex flex-col justify-between bg-rose-50/30">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              Pengurang (OFF &amp; SICK)
            </span>
            <span className="font-mono tabular-nums text-xs font-bold text-rose-700">
              −{quota.totalDeductions} MP
            </span>
          </div>

          <div className="mt-2 space-y-2">
            <div className="flex items-center gap-2">
              <span className="w-9 text-[11px] font-semibold text-slate-600 shrink-0">
                OFF
              </span>
              <div className="inline-flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateDeductionCount(
                      'off',
                      Math.max(0, metrics.offCount - 1)
                    )
                  }
                  disabled={metrics.offCount <= 0}
                  aria-label="Kurangi jumlah OFF"
                  className="h-6 w-6 inline-flex items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-3 w-3" aria-hidden="true" />
                </button>
                <input
                  aria-label="Jumlah staff OFF"
                  type="number"
                  min={0}
                  max={500}
                  value={metrics.offCount}
                  onChange={(e) =>
                    onUpdateDeductionCount(
                      'off',
                      Math.max(0, parseInt(e.target.value || '0', 10))
                    )
                  }
                  className="w-10 rounded border border-slate-200 bg-white py-0.5 text-center font-mono tabular-nums text-xs font-bold text-rose-700 focus:border-teal-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateDeductionCount('off', metrics.offCount + 1)
                  }
                  aria-label="Tambah jumlah OFF"
                  className="h-6 w-6 inline-flex items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
              <input
                aria-label="Nama staff OFF"
                type="text"
                value={schedule.staffDayOff}
                onChange={(e) => onUpdateField('staffDayOff', e.target.value)}
                placeholder="Nama..."
                className="min-w-0 flex-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="w-9 text-[11px] font-semibold text-slate-600 shrink-0">
                SICK
              </span>
              <div className="inline-flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateDeductionCount(
                      'sick',
                      Math.max(0, metrics.sickCount - 1)
                    )
                  }
                  disabled={metrics.sickCount <= 0}
                  aria-label="Kurangi jumlah SICK"
                  className="h-6 w-6 inline-flex items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-3 w-3" aria-hidden="true" />
                </button>
                <input
                  aria-label="Jumlah staff SICK"
                  type="number"
                  min={0}
                  max={500}
                  value={metrics.sickCount}
                  onChange={(e) =>
                    onUpdateDeductionCount(
                      'sick',
                      Math.max(0, parseInt(e.target.value || '0', 10))
                    )
                  }
                  className="w-10 rounded border border-slate-200 bg-white py-0.5 text-center font-mono tabular-nums text-xs font-bold text-rose-700 focus:border-teal-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateDeductionCount('sick', metrics.sickCount + 1)
                  }
                  aria-label="Tambah jumlah SICK"
                  className="h-6 w-6 inline-flex items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
              <input
                aria-label="Nama staff SICK"
                type="text"
                value={schedule.staffSick}
                onChange={(e) => onUpdateField('staffSick', e.target.value)}
                placeholder="Nama..."
                className="min-w-0 flex-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* 4. Casual (Backup MP, Min 1 Orang) */}
        <div className="p-4 flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">
            Casual (Min. {MIN_CASUAL_COUNT} Org)
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className={`font-mono tabular-nums text-2xl font-bold ${
                metrics.casualCount < MIN_CASUAL_COUNT
                  ? 'text-rose-700'
                  : 'text-amber-700'
              }`}
            >
              {metrics.casualCount}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              / Min. {neededCasualForScheduled} Org
            </span>
          </div>
          <div className="mt-1 space-y-1">
            <div
              className={`text-[11px] font-medium ${
                metrics.casualCount < neededCasualForScheduled
                  ? 'text-rose-700 font-semibold'
                  : 'text-emerald-700'
              }`}
            >
              {metrics.casualCount < MIN_CASUAL_COUNT
                ? `Belum terpenuhi (Min. ${MIN_CASUAL_COUNT} Casual)`
                : metrics.casualCount < neededCasualForScheduled
                  ? `Kurang ${neededCasualForScheduled - metrics.casualCount} backup (Min. ${quota.minOutletMp} MP)`
                  : `Terpenuhi (Backup ≥ ${neededCasualForScheduled})`}
            </div>
            {missingCasualToAdd > 0 && (
              <button
                type="button"
                onClick={onAutoAdjustCasualBackup}
                className="text-[11px] font-semibold text-teal-800 hover:underline cursor-pointer"
              >
                + Tambah {missingCasualToAdd} Casual Backup
              </button>
            )}
          </div>
        </div>

        {/* 5. Total MP & Validasi Divisi */}
        <div className="p-4 flex flex-col justify-between bg-slate-50/70">
          <span className="text-xs font-medium text-slate-600">
            Total Manpower
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className={`font-mono tabular-nums text-2xl font-bold ${
                validation.hasExceeded
                  ? 'text-rose-700'
                  : 'text-teal-800'
              }`}
            >
              {metrics.totalMp}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              / Min. {quota.minOutletMp} MP
            </span>
          </div>
          <div className="mt-1 space-y-0.5">
            <div className="text-[11px] font-mono tabular-nums text-slate-500">
              {metrics.staffInCharge} Staff + {metrics.casualCount} Casual
            </div>
            <div
              className={`text-[11px] font-semibold ${
                validation.overallStatus === 'exceeded'
                  ? 'text-rose-700'
                  : validation.overallStatus === 'unfulfilled'
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            >
              {validation.overallStatus === 'exceeded'
                ? 'MP Habis / Melebihi kuota divisi'
                : validation.overallStatus === 'unfulfilled'
                  ? 'MP belum terpenuhi'
                  : `Terpenuhi (≥ ${quota.minOutletMp} MP)`}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
