import { Calendar, Cloud, Lock, LogOut, Sparkles, Upload } from 'lucide-react';
import { User } from 'firebase/auth';
import { OutletConfig, OutletId, ScheduleData } from '../types/schedule';
import {
  computeOutletQuotaMetrics,
  computeScheduleMetrics,
  formatDateKeyToLabel,
  getOrderedOutlets,
  makeScheduleId,
} from '../utils/scheduleDefaults';

interface OutletDateBarProps {
  selectedDateKey: string;
  onChangeDateKey: (dateKey: string) => void;
  selectedOutletId: OutletId;
  outletConfigs: Record<OutletId, OutletConfig>;
  schedulesMap: Record<string, ScheduleData>;
  draftScheduleIds: Set<string>;
  onApplyQuotaTemplate: () => void;
  onOpenUploadSchedule: () => void;
  user: User;
  syncState: 'live' | 'saving' | 'saved' | 'error';
  onSignOutGoogle: () => void;
}

export function OutletDateBar({
  selectedDateKey,
  onChangeDateKey,
  selectedOutletId,
  outletConfigs,
  schedulesMap,
  draftScheduleIds,
  onApplyQuotaTemplate,
  onOpenUploadSchedule,
  user,
  syncState,
  onSignOutGoogle,
}: OutletDateBarProps) {
  const orderedOutlets = getOrderedOutlets(outletConfigs);
  const activeOutlet =
    outletConfigs[selectedOutletId] || orderedOutlets[0];

  const scheduledOutletsCount = orderedOutlets.filter((o) => {
    const doc = schedulesMap[makeScheduleId(selectedDateKey, o.outletId)];
    return doc && computeScheduleMetrics(doc).totalMp > 0;
  }).length;

  return (
    <section
      aria-label="Pemilihan Tanggal, Outlet Terkunci, dan Sinkronisasi"
      className="no-print border border-slate-200 bg-white rounded-lg overflow-hidden"
    >
      {/* Top Row: Date Picker + Quick Template + Upload Schedule + Locked Outlet Badge + Cloud Sync */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-teal-700 shrink-0" aria-hidden="true" />
            <label
              htmlFor="schedule-date-picker"
              className="text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              Tanggal Jadwal
            </label>
            <input
              id="schedule-date-picker"
              type="date"
              value={selectedDateKey}
              onChange={(e) => {
                if (e.target.value) onChangeDateKey(e.target.value);
              }}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
            />
          </div>

          <span className="text-xs text-slate-500 whitespace-nowrap">
            {formatDateKeyToLabel(selectedDateKey)}
            <span aria-hidden="true" className="mx-1.5 text-slate-300">
              ·
            </span>
            <span className="font-mono tabular-nums font-medium text-slate-700">
              {scheduledOutletsCount}/{orderedOutlets.length} Outlet Terjadwal
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center gap-1.5 rounded-md border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 whitespace-nowrap shrink-0"
            title="Outlet terkunci selama sesi login ini agar tidak salah mengisi outlet lain. Keluar akun untuk memilih outlet lain."
          >
            <Lock className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            <span>Terkunci: {activeOutlet?.outletName || selectedOutletId}</span>
          </div>

          <button
            type="button"
            onClick={onOpenUploadSchedule}
            className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Unggah file jadwal (Excel/CSV/PDF/Gambar) untuk mengisi otomatis setiap shift, divisi, dan data OFF"
          >
            <Upload className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
            <span>Upload Schedule</span>
          </button>

          <button
            type="button"
            onClick={onApplyQuotaTemplate}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 hover:border-teal-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Buat ulang gelombang shift dari kuota Man Power Divisi outlet ini"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Isi Shift dari Kuota Divisi</span>
          </button>

          {/* Cloud Auth & Sync Status */}
          <div className="flex items-center gap-2 border-l border-slate-200 pl-2.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <Cloud className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline max-w-[160px] truncate font-medium text-slate-700">
                {user.email}
              </span>
              <span className="text-slate-400">·</span>
              <span
                className={`text-xs font-medium whitespace-nowrap ${
                  syncState === 'error'
                    ? 'text-rose-700'
                    : syncState === 'saving'
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                {syncState === 'saving'
                  ? 'Mengirim...'
                  : syncState === 'error'
                    ? 'Kendala Cloud'
                    : 'Live Sync Aktif'}
              </span>
            </div>
            <button
              type="button"
              onClick={onSignOutGoogle}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
              title="Keluar dari akun Google untuk mengganti akun atau outlet"
            >
              <LogOut className="h-3 w-3" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Row: Locked Outlet Status Grid (Cannot switch to other outlets) */}
      <div
        aria-label="Status Outlet Terkunci"
        className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-px bg-slate-200"
      >
        {orderedOutlets.map((outletCfg) => {
          const isSelected = outletCfg.outletId === selectedOutletId;
          const schedId = makeScheduleId(selectedDateKey, outletCfg.outletId);
          const hasDraft = draftScheduleIds.has(schedId);
          const sched = schedulesMap[schedId];
          const schedMp = sched ? computeScheduleMetrics(sched).totalMp : 0;
          const quotaTarget = computeOutletQuotaMetrics(
            outletCfg,
            sched
          ).effectiveTotalTarget;

          return (
            <button
              key={outletCfg.outletId}
              type="button"
              disabled={!isSelected}
              aria-current={isSelected ? 'true' : undefined}
              title={
                isSelected
                  ? `Outlet aktif: ${outletCfg.outletName}`
                  : `Terkunci: Anda sedang mengisi ${activeOutlet?.outletName || 'outlet terpilih'} dan tidak dapat mengisi outlet lain`
              }
              className={`px-3 py-2.5 text-left transition-colors ${
                isSelected
                  ? 'bg-teal-700 text-white cursor-default'
                  : 'bg-slate-50 text-slate-400 opacity-75 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-display text-xs font-bold tracking-tight truncate">
                  {outletCfg.outletName}
                </span>
                {isSelected ? (
                  hasDraft && (
                    <span
                      title="Ada draf belum di-submit"
                      className="text-[10px] font-mono font-bold shrink-0 text-amber-200"
                    >
                      • Draf
                    </span>
                  )
                ) : (
                  <Lock className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                )}
              </div>
              <div
                className={`mt-1 font-mono tabular-nums text-[11px] flex items-center justify-between ${
                  isSelected ? 'text-teal-100' : 'text-slate-400'
                }`}
              >
                <span>
                  {isSelected
                    ? schedMp > 0
                      ? `${schedMp} MP terjadwal`
                      : 'Belum diatur'
                    : 'Terkunci'}
                </span>
                <span className={isSelected ? 'text-teal-200' : 'text-slate-400'}>
                  /{quotaTarget}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
