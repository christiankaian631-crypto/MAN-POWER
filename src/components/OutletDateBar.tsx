import { useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  Cloud,
  LogOut,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { OutletConfig, OutletId, ScheduleData } from '../types/schedule';
import {
  DEFAULT_MIN_OUTLET_MP,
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
  onSelectOutlet: (outletId: OutletId) => void;
  onSwitchOutletScreen: () => void;
  outletConfigs: Record<OutletId, OutletConfig>;
  schedulesMap: Record<string, ScheduleData>;
  draftScheduleIds: Set<string>;
  onApplyQuotaTemplate: () => void;
  onAddOutlet: (outletName: string, minOutletMp: number) => void;
  user: User;
  syncState: 'live' | 'saving' | 'saved' | 'error';
  onSignOutGoogle: () => void;
}

export function OutletDateBar({
  selectedDateKey,
  onChangeDateKey,
  selectedOutletId,
  onSelectOutlet,
  onSwitchOutletScreen,
  outletConfigs,
  schedulesMap,
  draftScheduleIds,
  onApplyQuotaTemplate,
  onAddOutlet,
  user,
  syncState,
  onSignOutGoogle,
}: OutletDateBarProps) {
  const [isAddingOutlet, setIsAddingOutlet] = useState(false);
  const [newOutletName, setNewOutletName] = useState('');
  const [newOutletMinMp, setNewOutletMinMp] = useState(DEFAULT_MIN_OUTLET_MP);
  const [formError, setFormError] = useState('');

  const orderedOutlets = getOrderedOutlets(outletConfigs);

  const scheduledOutletsCount = orderedOutlets.filter((o) => {
    const doc = schedulesMap[makeScheduleId(selectedDateKey, o.outletId)];
    return doc && computeScheduleMetrics(doc).totalMp > 0;
  }).length;

  const handleSubmitNewOutlet = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newOutletName.trim();
    if (!trimmed) {
      setFormError('Nama outlet wajib diisi.');
      return;
    }
    if (trimmed.length > 80) {
      setFormError('Nama outlet maksimal 80 karakter.');
      return;
    }
    const isDuplicate = orderedOutlets.some(
      (o) => o.outletName.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (isDuplicate) {
      setFormError('Nama outlet sudah ada.');
      return;
    }
    onAddOutlet(trimmed, newOutletMinMp);
    setNewOutletName('');
    setNewOutletMinMp(DEFAULT_MIN_OUTLET_MP);
    setFormError('');
    setIsAddingOutlet(false);
  };

  return (
    <section
      aria-label="Pemilihan Tanggal, Outlet, dan Sinkronisasi"
      className="no-print border border-slate-200 bg-white rounded-lg overflow-hidden"
    >
      {/* Top Row: Date Picker + Quick Template + Tambah Outlet + Switch Outlet + Cloud Sync */}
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
          <button
            type="button"
            onClick={onSwitchOutletScreen}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            <span>Ganti Outlet</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsAddingOutlet((prev) => !prev);
              setFormError('');
            }}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isAddingOutlet
                ? 'border-teal-700 bg-teal-50 text-teal-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
            }`}
          >
            <Plus className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            <span>Tambah Outlet</span>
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
              title="Keluar dari akun Google"
            >
              <LogOut className="h-3 w-3" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline Add Outlet Bar */}
      {isAddingOutlet && (
        <form
          onSubmit={handleSubmitNewOutlet}
          className="border-b border-slate-200 bg-teal-50/40 px-4 py-3 sm:px-5 flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[200px]">
            <label
              htmlFor="new-outlet-name"
              className="block text-[11px] font-semibold text-slate-700 mb-1"
            >
              Nama Outlet Baru
            </label>
            <input
              id="new-outlet-name"
              type="text"
              autoFocus
              maxLength={80}
              value={newOutletName}
              onChange={(e) => {
                setNewOutletName(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="Contoh: SH GRAND INDONESIA"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
            />
          </div>

          <div className="w-32">
            <label
              htmlFor="new-outlet-min-mp"
              className="block text-[11px] font-semibold text-slate-700 mb-1"
            >
              Min. MP Outlet
            </label>
            <input
              id="new-outlet-min-mp"
              type="number"
              min={0}
              max={500}
              value={newOutletMinMp}
              onChange={(e) =>
                setNewOutletMinMp(
                  Math.max(0, Math.min(500, parseInt(e.target.value || '0', 10) || 0))
                )
              }
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono tabular-nums text-xs font-bold text-slate-900 focus:border-teal-700 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Simpan Outlet</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsAddingOutlet(false);
                setFormError('');
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Batal</span>
            </button>
          </div>

          {formError && (
            <p className="w-full text-xs font-medium text-rose-700">{formError}</p>
          )}
        </form>
      )}

      {/* Bottom Row: Dynamic Outlet Switcher Grid */}
      <div
        role="tablist"
        aria-label="Pilih Outlet"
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
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectOutlet(outletCfg.outletId)}
              className={`px-3 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-teal-700 ${
                isSelected
                  ? 'bg-teal-700 text-white'
                  : 'bg-white hover:bg-slate-50 text-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-display text-xs font-bold tracking-tight truncate">
                  {outletCfg.outletName}
                </span>
                {hasDraft && (
                  <span
                    title="Ada draf belum di-submit"
                    className={`text-[10px] font-mono font-bold shrink-0 ${
                      isSelected ? 'text-amber-200' : 'text-amber-700'
                    }`}
                  >
                    • Draf
                  </span>
                )}
              </div>
              <div
                className={`mt-1 font-mono tabular-nums text-[11px] flex items-center justify-between ${
                  isSelected ? 'text-teal-100' : 'text-slate-500'
                }`}
              >
                <span>
                  {schedMp > 0 ? `${schedMp} MP terjadwal` : 'Belum diatur'}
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

