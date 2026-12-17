import { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  Check,
  LogIn,
  LogOut,
  Plus,
  ShieldCheck,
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

interface AuthOutletGateProps {
  authReady: boolean;
  user: User | null;
  authError: string;
  isSigningIn: boolean;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  selectedDateKey: string;
  onChangeDateKey: (dateKey: string) => void;
  selectedOutletId: OutletId;
  onSelectOutlet: (outletId: OutletId) => void;
  outletConfigs: Record<OutletId, OutletConfig>;
  draftSchedulesMap: Record<string, ScheduleData>;
  cloudSchedulesMap: Record<string, ScheduleData>;
  onAddOutlet: (outletName: string, minOutletMp: number) => void;
  onConfirmEnterWorkspace: () => void;
  syncError: string;
}

export function AuthOutletGate({
  authReady,
  user,
  authError,
  isSigningIn,
  onSignInGoogle,
  onSignOutGoogle,
  selectedDateKey,
  onChangeDateKey,
  selectedOutletId,
  onSelectOutlet,
  outletConfigs,
  draftSchedulesMap,
  cloudSchedulesMap,
  onAddOutlet,
  onConfirmEnterWorkspace,
  syncError,
}: AuthOutletGateProps) {
  const [isAddingOutlet, setIsAddingOutlet] = useState(false);
  const [newOutletName, setNewOutletName] = useState('');
  const [newOutletMinMp, setNewOutletMinMp] = useState(DEFAULT_MIN_OUTLET_MP);
  const [formError, setFormError] = useState('');

  const orderedOutlets = getOrderedOutlets(outletConfigs);
  const selectedOutlet =
    outletConfigs[selectedOutletId] || orderedOutlets[0];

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

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center space-y-2">
          <p className="font-display text-lg font-bold text-slate-900">
            Justus ShiftDesk
          </p>
          <p className="text-xs text-slate-500">
            Memeriksa sesi login Google...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-6 py-5">
            <div className="flex items-center gap-2 text-teal-800 text-xs font-semibold">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Akses Operasional ShiftDesk</span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
              Masuk Akun Google
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Login dengan Google terlebih dahulu, lalu pilih outlet yang akan diisi agar data antar outlet tidak tertukar.
            </p>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-md border border-teal-700 bg-teal-50/70 px-3 py-2.5">
                <div className="font-mono font-bold text-teal-800">
                  LANGKAH 1
                </div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  Login Google
                </div>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="font-mono font-bold text-slate-400">
                  LANGKAH 2
                </div>
                <div className="mt-0.5 font-medium text-slate-500">
                  Pilih Outlet
                </div>
              </div>
            </div>

            {authError && (
              <div className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                {authError}
              </div>
            )}

            <button
              type="button"
              disabled={isSigningIn}
              onClick={onSignInGoogle}
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>
                {isSigningIn ? 'Membuka Login Google...' : 'Masuk dengan Google'}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top User Strip */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-3.5 sm:px-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              Justus ShiftDesk
            </span>
            <span className="ml-2.5 text-xs text-slate-500">
              Pilih Outlet Kerja
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-xs font-semibold text-slate-900">
                {user.displayName || 'Akun Google'}
              </div>
              <div className="text-[11px] text-slate-500">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={onSignOutGoogle}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 space-y-6">
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">
                Pilih Outlet Sebelum Mengisi Data
              </h1>
              <p className="mt-0.5 text-xs text-slate-600">
                Outlet yang Anda pilih akan dikunci selama sesi ini sehingga Anda tidak dapat mengisi data outlet lain.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5">
                <Calendar
                  className="h-4 w-4 text-teal-700 shrink-0"
                  aria-hidden="true"
                />
                <label
                  htmlFor="gate-date-picker"
                  className="text-xs font-semibold text-slate-700"
                >
                  Tanggal
                </label>
                <input
                  id="gate-date-picker"
                  type="date"
                  value={selectedDateKey}
                  onChange={(e) => {
                    if (e.target.value) onChangeDateKey(e.target.value);
                  }}
                  className="bg-transparent font-mono text-xs font-bold text-slate-900 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsAddingOutlet((prev) => !prev);
                  setFormError('');
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                <span>Tambah Outlet</span>
              </button>
            </div>
          </div>

          {syncError && (
            <div className="border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs text-amber-900">
              Sinkronisasi Firestore mengalami kendala ({syncError}). Pengisian tetap tersimpan sebagai draf lokal sampai koneksi &amp; aturan Firestore siap.
            </div>
          )}

          {isAddingOutlet && (
            <form
              onSubmit={handleSubmitNewOutlet}
              className="border-b border-slate-200 bg-teal-50/40 px-5 py-3.5 flex flex-wrap items-end gap-3"
            >
              <div className="flex-1 min-w-[200px]">
                <label
                  htmlFor="gate-new-outlet-name"
                  className="block text-[11px] font-semibold text-slate-700 mb-1"
                >
                  Nama Outlet Baru
                </label>
                <input
                  id="gate-new-outlet-name"
                  type="text"
                  autoFocus
                  maxLength={80}
                  value={newOutletName}
                  onChange={(e) => {
                    setNewOutletName(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Contoh: SH GRAND INDONESIA"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>

              <div className="w-32">
                <label
                  htmlFor="gate-new-outlet-mp"
                  className="block text-[11px] font-semibold text-slate-700 mb-1"
                >
                  Min. MP Outlet
                </label>
                <input
                  id="gate-new-outlet-mp"
                  type="number"
                  min={0}
                  max={500}
                  value={newOutletMinMp}
                  onChange={(e) =>
                    setNewOutletMinMp(
                      Math.max(
                        0,
                        Math.min(500, parseInt(e.target.value || '0', 10) || 0)
                      )
                    )
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono tabular-nums text-xs font-bold text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Simpan Outlet</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddingOutlet(false)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Batal</span>
                </button>
              </div>

              {formError && (
                <p className="w-full text-xs font-medium text-rose-700">
                  {formError}
                </p>
              )}
            </form>
          )}

          {/* Outlet Cards */}
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {orderedOutlets.map((cfg) => {
              const isSelected = cfg.outletId === selectedOutletId;
              const schedId = makeScheduleId(selectedDateKey, cfg.outletId);
              const draftSched = draftSchedulesMap[schedId];
              const cloudSched = cloudSchedulesMap[schedId];
              const activeSched = draftSched || cloudSched;
              const mpCount = activeSched
                ? computeScheduleMetrics(activeSched).totalMp
                : 0;
              const targetMp = computeOutletQuotaMetrics(
                cfg,
                activeSched
              ).effectiveTotalTarget;

              return (
                <button
                  key={cfg.outletId}
                  type="button"
                  onClick={() => onSelectOutlet(cfg.outletId)}
                  className={`text-left rounded-lg border p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-teal-700 bg-teal-50/70 ring-1 ring-teal-700'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2
                        className={`h-4 w-4 shrink-0 ${
                          isSelected ? 'text-teal-700' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-display text-sm font-bold text-slate-900 truncate">
                        {cfg.outletName}
                      </span>
                    </div>
                    {isSelected && (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-teal-700 text-white shrink-0">
                        <Check className="h-3 w-3" aria-hidden="true" />
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="text-slate-500">
                      Target: {targetMp} MP
                    </span>
                    {draftSched ? (
                      <span className="font-semibold text-amber-700">
                        Draf ({mpCount} MP)
                      </span>
                    ) : mpCount > 0 ? (
                      <span className="font-semibold text-emerald-700">
                        Tersubmit ({mpCount} MP)
                      </span>
                    ) : (
                      <span className="text-slate-400">Belum diisi</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Confirm Selected Outlet Bar */}
          <div className="border-t border-slate-200 bg-slate-50 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-600">
              <span>Outlet terpilih: </span>
              <span className="font-display text-sm font-bold text-slate-900">
                {selectedOutlet?.outletName || '-'}
              </span>
              <span aria-hidden="true" className="mx-2 text-slate-300">
                ·
              </span>
              <span className="font-medium text-slate-700">
                {formatDateKeyToLabel(selectedDateKey)}
              </span>
            </div>

            <button
              type="button"
              onClick={onConfirmEnterWorkspace}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors cursor-pointer"
            >
              <span>Masuk ke {selectedOutlet?.outletName || 'Outlet'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
