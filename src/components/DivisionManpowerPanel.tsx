import { Check, Info, Lock, Minus, Plus, Send, Sparkles, Trash2 } from 'lucide-react';
import {
  OutletConfig,
  OutletId,
  ScheduleData,
} from '../types/schedule';
import {
  computeOutletQuotaMetrics,
  computeScheduleMetrics,
  formatDateKeyToLabel,
  getDivisionDeduction,
  getOrderedOutlets,
  makeScheduleId,
} from '../utils/scheduleDefaults';

interface DivisionManpowerPanelProps {
  selectedDateKey: string;
  selectedOutletId: OutletId;
  outletConfigs: Record<OutletId, OutletConfig>;
  schedulesMap: Record<string, ScheduleData>;
  currentSchedule: ScheduleData;
  onUpdateQuotaCount: (
    outletId: OutletId,
    divisionId: string,
    delta: number
  ) => void;
  onSetQuotaCount: (
    outletId: OutletId,
    divisionId: string,
    value: number
  ) => void;
  onSetMinOutletMp: (outletId: OutletId, value: number) => void;
  onUpdateDivisionName: (
    outletId: OutletId,
    divisionId: string,
    name: string
  ) => void;
  onToggleDivisionCasual: (outletId: OutletId, divisionId: string) => void;
  onAddDivision: (outletId: OutletId) => void;
  onRemoveDivision: (outletId: OutletId, divisionId: string) => void;
  onUpdateDivisionDeduction: (
    divisionName: string,
    type: 'off' | 'sick',
    value: number
  ) => void;
  onApplyQuotaToSchedule: () => void;
  hasUnsavedDivisionChanges: boolean;
  isSubmittingDivision: boolean;
  divisionSubmitFeedback: string;
  onSubmitDivisionData: () => void;
}

export function DivisionManpowerPanel({
  selectedDateKey,
  selectedOutletId,
  outletConfigs,
  schedulesMap,
  currentSchedule,
  onUpdateQuotaCount,
  onSetQuotaCount,
  onSetMinOutletMp,
  onUpdateDivisionName,
  onToggleDivisionCasual,
  onAddDivision,
  onRemoveDivision,
  onUpdateDivisionDeduction,
  onApplyQuotaToSchedule,
  hasUnsavedDivisionChanges,
  isSubmittingDivision,
  divisionSubmitFeedback,
  onSubmitDivisionData,
}: DivisionManpowerPanelProps) {
  const activeConfig = outletConfigs[selectedOutletId];
  const activeQuota = computeOutletQuotaMetrics(activeConfig, currentSchedule);
  const currentMetrics = computeScheduleMetrics(currentSchedule);

  const getScheduledCountForDivision = (
    division: string,
    isCasual: boolean
  ): number => {
    const targetName = division.trim().toLowerCase();
    let total = 0;
    for (const shift of currentSchedule.shifts) {
      for (const role of shift.roles) {
        if (
          role.role.trim().toLowerCase() === targetName &&
          role.isCasual === isCasual
        ) {
          total += role.count;
        }
      }
    }
    return total;
  };

  let allOutletsMinTotal = 0;
  let allOutletsDeductionsTotal = 0;
  let allOutletsRequiredBackup = 0;
  let allOutletsScheduledStaff = 0;
  let allOutletsScheduledCasual = 0;

  const orderedOutlets = getOrderedOutlets(outletConfigs);

  const allOutletsRows = orderedOutlets.map((cfg) => {
    const sched = schedulesMap[makeScheduleId(selectedDateKey, cfg.outletId)];
    const qm = computeOutletQuotaMetrics(cfg, sched);
    const sm = sched
      ? computeScheduleMetrics(sched)
      : {
          staffInCharge: 0,
          casualCount: 0,
          totalMp: 0,
          offCount: 0,
          sickCount: 0,
          totalDeductions: 0,
          roleTotals: [],
        };

    allOutletsMinTotal += qm.minOutletMp;
    allOutletsDeductionsTotal += sm.totalDeductions;
    allOutletsRequiredBackup += qm.requiredCasualBackup;
    allOutletsScheduledStaff += sm.staffInCharge;
    allOutletsScheduledCasual += sm.casualCount;

    return {
      cfg,
      qm,
      sm,
    };
  });

  return (
    <div className="space-y-6">
      {/* Active Outlet Division Input & Casual Backup Policy */}
      <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Input Man Power Divisi &amp; Casual Backup — {activeConfig.outletName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Atur kuota divisi, pengurang OFF &amp; SICK untuk tanggal{' '}
              <span className="font-medium text-slate-700">
                {formatDateKeyToLabel(selectedDateKey)}
              </span>
              , serta batas minimum MP outlet termasuk Casual
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5">
              <label
                htmlFor="min-outlet-mp-input"
                className="text-xs font-medium text-slate-600 whitespace-nowrap"
              >
                Min. MP Outlet:
              </label>
              <input
                id="min-outlet-mp-input"
                type="number"
                min={0}
                max={500}
                value={activeQuota.minOutletMp}
                onChange={(e) =>
                  onSetMinOutletMp(
                    selectedOutletId,
                    Math.max(0, parseInt(e.target.value || '0', 10))
                  )
                }
                className="w-12 rounded border border-slate-200 bg-white py-0.5 text-center font-mono tabular-nums text-xs font-bold text-teal-800 focus:border-teal-700 focus:outline-none"
              />
              <span className="text-xs text-slate-500">Org</span>
            </div>

            <button
              type="button"
              onClick={() => onAddDivision(selectedOutletId)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tambah Divisi</span>
            </button>

            <button
              type="button"
              onClick={onApplyQuotaToSchedule}
              className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Terapkan + Casual Backup ke Shift</span>
            </button>
          </div>
        </div>

        {/* Casual Backup Explanation Strip */}
        <div className="border-b border-slate-200 bg-amber-50/50 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-slate-700">
            <span className="font-semibold text-slate-900">Aturan Backup Casual:</span>{' '}
            Kuota Staff ({activeQuota.staffTarget}) − OFF ({currentMetrics.offCount}) − SICK ({currentMetrics.sickCount}) ={' '}
            <span className="font-mono font-bold text-slate-900">
              {activeQuota.effectiveStaffTarget} Staff Efektif
            </span>
            . Untuk menjaga minimum{' '}
            <span className="font-mono font-bold text-teal-800">
              {activeQuota.minOutletMp} MP
            </span>
            , dibutuhkan{' '}
            <span className="font-mono font-bold text-amber-800">
              {activeQuota.requiredCasualBackup} Casual Backup
            </span>
            .
          </div>
          <div className="font-mono tabular-nums font-bold text-teal-800">
            Target Akhir: {activeQuota.effectiveStaffTarget} + {Math.max(activeQuota.casualTarget, activeQuota.requiredCasualBackup)} Casual ≥ {activeQuota.minOutletMp} MP
          </div>
        </div>

        {/* Petunjuk Penginputan Man Power */}
        <div className="border-b border-sky-200 bg-sky-50/70 px-5 py-2.5 flex items-start gap-2 text-xs text-slate-700">
          <Info className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <span>
              <strong className="text-indigo-900">Isi Man Power:</strong> sesuaikan kolom Kuota MP Outlet dengan jumlah man power Anda di setiap divisi.
            </span>
            <span>
              <strong className="text-rose-800">Jadwal OFF &amp; SICK:</strong> tentukan langsung per tanggal di kolom OFF (−) dan SICK (−) untuk {formatDateKeyToLabel(selectedDateKey)}.
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="text-xs font-bold">
                <th className="py-2.5 pl-5 pr-3 bg-teal-50 text-teal-900 border-b-2 border-teal-200">
                  Nama Divisi / Posisi
                </th>
                <th className="py-2.5 px-3 bg-amber-50 text-amber-900 border-b-2 border-amber-200">
                  Kategori
                </th>
                <th className="py-2.5 px-3 text-right bg-indigo-50 text-indigo-900 border-b-2 border-indigo-200">
                  Kuota MP Outlet
                </th>
                <th className="py-2.5 px-3 text-right bg-rose-50 text-rose-800 border-b-2 border-rose-200">
                  OFF (−)
                </th>
                <th className="py-2.5 px-3 text-right bg-orange-50 text-orange-800 border-b-2 border-orange-200">
                  SICK (−)
                </th>
                <th className="py-2.5 px-3 text-right bg-emerald-50 text-emerald-900 border-b-2 border-emerald-200">
                  Efektif / Backup
                </th>
                <th className="py-2.5 px-3 text-right bg-sky-50 text-sky-900 border-b-2 border-sky-200">
                  Terjadwal
                </th>
                <th className="py-2.5 px-3 text-right bg-violet-50 text-violet-900 border-b-2 border-violet-200">
                  Selisih
                </th>
                <th className="py-2.5 pl-3 pr-5 text-right bg-slate-100 text-slate-700 border-b-2 border-slate-300">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {activeConfig.divisionQuotas.map((div) => {
                const ded = getDivisionDeduction(currentSchedule, div.division);
                const effectiveDivTarget = div.isCasual
                  ? Math.max(1, div.targetCount, activeQuota.requiredCasualBackup)
                  : Math.max(0, div.targetCount - ded.off - ded.sick);
                const scheduled = getScheduledCountForDivision(
                  div.division,
                  div.isCasual
                );
                const diff = scheduled - effectiveDivTarget;
                const casualUnderMin = div.isCasual && scheduled < 1;
                return (
                  <tr
                    key={div.id}
                    className="hover:bg-slate-50/60 transition-colors"
                  >
                    <td className="py-2.5 pl-5 pr-3">
                      <input
                        aria-label="Nama divisi"
                        type="text"
                        value={div.division}
                        onChange={(e) =>
                          onUpdateDivisionName(
                            selectedOutletId,
                            div.id,
                            e.target.value
                          )
                        }
                        className="w-full min-w-[130px] bg-transparent border-b border-transparent hover:border-slate-300 focus:border-teal-700 focus:outline-none font-medium text-slate-900"
                      />
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onToggleDivisionCasual(selectedOutletId, div.id)
                        }
                        className={`text-xs font-medium px-2 py-1 rounded border transition-colors cursor-pointer ${
                          div.isCasual
                            ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {div.isCasual ? 'Casual (Min. 1)' : 'Staff'}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuotaCount(selectedOutletId, div.id, -1)
                          }
                          disabled={
                            div.isCasual ? div.targetCount <= 1 : div.targetCount <= 0
                          }
                          aria-label={`Kurangi kuota ${div.division}`}
                          className="h-6 w-6 inline-flex items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <input
                          aria-label={`Input jumlah MP ${div.division}`}
                          type="number"
                          min={div.isCasual ? 1 : 0}
                          max={200}
                          value={div.targetCount}
                          onChange={(e) => {
                            const rawVal = parseInt(e.target.value || '0', 10);
                            const minVal = div.isCasual ? 1 : 0;
                            onSetQuotaCount(
                              selectedOutletId,
                              div.id,
                              Math.max(minVal, Number.isNaN(rawVal) ? minVal : rawVal)
                            );
                          }}
                          className="w-11 rounded border border-slate-200 bg-white py-0.5 text-center font-mono tabular-nums text-xs font-bold text-slate-900 focus:border-teal-700 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuotaCount(selectedOutletId, div.id, 1)
                          }
                          aria-label={`Tambah kuota ${div.division}`}
                          className="h-6 w-6 inline-flex items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {div.isCasual ? (
                        <span className="text-xs text-slate-400">—</span>
                      ) : (
                        <input
                          aria-label={`OFF divisi ${div.division}`}
                          type="number"
                          min={0}
                          max={200}
                          value={ded.off}
                          onChange={(e) =>
                            onUpdateDivisionDeduction(
                              div.division,
                              'off',
                              Math.max(0, parseInt(e.target.value || '0', 10))
                            )
                          }
                          className="w-12 rounded border border-rose-200 bg-rose-50/50 py-0.5 text-center font-mono tabular-nums text-xs font-bold text-rose-700 focus:border-teal-700 focus:bg-white focus:outline-none"
                        />
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {div.isCasual ? (
                        <span className="text-xs text-slate-400">—</span>
                      ) : (
                        <input
                          aria-label={`SICK divisi ${div.division}`}
                          type="number"
                          min={0}
                          max={200}
                          value={ded.sick}
                          onChange={(e) =>
                            onUpdateDivisionDeduction(
                              div.division,
                              'sick',
                              Math.max(0, parseInt(e.target.value || '0', 10))
                            )
                          }
                          className="w-12 rounded border border-rose-200 bg-rose-50/50 py-0.5 text-center font-mono tabular-nums text-xs font-bold text-rose-700 focus:border-teal-700 focus:bg-white focus:outline-none"
                        />
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-teal-800">
                      {effectiveDivTarget}
                      {div.isCasual && activeQuota.requiredCasualBackup > div.targetCount && (
                        <span className="block text-[10px] font-sans font-medium text-amber-700">
                          Min. Backup {activeQuota.requiredCasualBackup}
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-800">
                      {scheduled}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap">
                      {diff > 0 ? (
                        <span className="text-rose-700">
                          MP Habis (+{diff})
                        </span>
                      ) : casualUnderMin ? (
                        <span className="text-rose-700">
                          Belum Terpenuhi (Min. 1)
                        </span>
                      ) : diff < 0 ? (
                        <span className="text-amber-700">
                          Belum Terpenuhi ({diff})
                        </span>
                      ) : (
                        <span className="text-emerald-700">Terpenuhi</span>
                      )}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onRemoveDivision(selectedOutletId, div.id)
                        }
                        aria-label={`Hapus divisi ${div.division}`}
                        className="p-1.5 rounded text-slate-400 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <td colSpan={2} className="py-3 pl-5 pr-3 text-xs sm:text-sm">
                  Total ({activeQuota.staffTarget} Staff · Min. Outlet{' '}
                  {activeQuota.minOutletMp} MP)
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                  {activeQuota.totalTarget}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-rose-700">
                  −{currentMetrics.offCount}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-rose-700">
                  −{currentMetrics.sickCount}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-base font-bold text-teal-800">
                  {activeQuota.effectiveTotalTarget} MP
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-base font-bold text-slate-900">
                  {currentMetrics.totalMp} MP
                </td>
                <td
                  colSpan={2}
                  className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-xs"
                >
                  {currentMetrics.totalMp >= activeQuota.minOutletMp ? (
                    <span className="text-emerald-700 font-semibold">
                      Aman (≥ {activeQuota.minOutletMp} MP)
                    </span>
                  ) : (
                    <span className="text-rose-700 font-semibold">
                      Kurang {activeQuota.minOutletMp - currentMetrics.totalMp} MP
                    </span>
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Submit Bar for Division Quotas & Deductions */}
        <div
          className={`border-t px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
            hasUnsavedDivisionChanges
              ? 'border-amber-200 bg-amber-50/70'
              : 'border-slate-200 bg-slate-50/60'
          }`}
        >
          <div className="text-xs">
            {divisionSubmitFeedback ? (
              <span className="font-semibold text-emerald-700 inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {divisionSubmitFeedback}
              </span>
            ) : hasUnsavedDivisionChanges ? (
              <span className="font-semibold text-amber-900">
                Ada perubahan kuota divisi / OFF-SICK untuk {activeConfig.outletName} yang belum di-submit.
              </span>
            ) : (
              <span className="text-slate-600">
                Kuota divisi {activeConfig.outletName} sudah tersimpan di cloud.
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onSubmitDivisionData}
            disabled={isSubmittingDivision}
            className="inline-flex items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {isSubmittingDivision
                ? 'Menyimpan...'
                : `Submit Kuota ${activeConfig.outletName}`}
            </span>
          </button>
        </div>
      </section>

      {/* All Outlets Comparison Matrix */}
      <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Ringkasan Man Power, Pengurang &amp; Casual Backup Seluruh Outlet ({orderedOutlets.length} Outlet)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Tampilan baca-saja untuk tanggal {formatDateKeyToLabel(selectedDateKey)}. Pengisian terkunci pada outlet{' '}
              <span className="font-semibold text-teal-800">{activeConfig.outletName}</span>.
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs font-semibold text-teal-800">
            Terjadwal: {allOutletsScheduledStaff + allOutletsScheduledCasual} / Min. Total:{' '}
            {allOutletsMinTotal} MP
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 pl-5 pr-3">Outlet</th>
                <th className="py-2.5 px-3 text-right">Kuota Staff</th>
                <th className="py-2.5 px-3 text-right text-rose-700">OFF / SICK (−)</th>
                <th className="py-2.5 px-3 text-right">Min. Outlet</th>
                <th className="py-2.5 px-3 text-right text-amber-800">Min. Casual Backup</th>
                <th className="py-2.5 px-3 text-right">Terjadwal (Staff / Casual)</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Total Terjadwal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {allOutletsRows.map((row) => {
                const isSelected = row.cfg.outletId === selectedOutletId;
                return (
                  <tr
                    key={row.cfg.outletId}
                    className={
                      isSelected
                        ? 'bg-teal-50/70 font-medium'
                        : 'bg-white text-slate-500'
                    }
                  >
                    <td className="py-2.5 pl-5 pr-3 font-display font-semibold text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>{row.cfg.outletName}</span>
                        {isSelected ? (
                          <span className="text-[11px] font-sans font-semibold text-teal-700">
                            (Aktif)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-slate-400">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            <span>Terkunci</span>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.qm.staffTarget}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-700">
                      {row.sm.totalDeductions > 0
                        ? `−${row.sm.totalDeductions} (${row.sm.offCount}O/${row.sm.sickCount}S)`
                        : '0'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {row.qm.minOutletMp}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-amber-800">
                      {row.qm.requiredCasualBackup} Casual
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600">
                      {row.sm.totalMp > 0
                        ? `${row.sm.staffInCharge} Staff · ${row.sm.casualCount} Casual`
                        : 'Belum diisi'}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums font-bold text-teal-800">
                      {row.sm.totalMp > 0 ? `${row.sm.totalMp} MP` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <td className="py-3 pl-5 pr-3">Total Gabungan {orderedOutlets.length} Outlet</td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {allOutletsRows.reduce((s, r) => s + r.qm.staffTarget, 0)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-700">
                  −{allOutletsDeductionsTotal}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums font-bold">
                  {allOutletsMinTotal}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-amber-800">
                  {allOutletsRequiredBackup} Casual
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                  {allOutletsScheduledStaff} Staff · {allOutletsScheduledCasual} Casual
                </td>
                <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums font-bold text-teal-800">
                  {allOutletsScheduledStaff + allOutletsScheduledCasual} MP
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
