import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Info,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Send,
  Sheet,
  Trash2,
  Upload,
} from 'lucide-react';
import { OutletConfig, ScheduleData } from '../types/schedule';
import {
  DivisionStatusItem,
  MIN_CASUAL_COUNT,
  computeScheduleMetrics,
  evaluateDivisionFulfillment,
  generateCSV,
  generateExcelTSV,
  getShiftTotal,
} from '../utils/scheduleDefaults';

interface ScheduleTableViewProps {
  schedule: ScheduleData;
  outletConfig: OutletConfig;
  onUpdateRoleCount: (shiftId: string, roleId: string, delta: number) => void;
  onUpdateRoleName: (
    shiftId: string,
    roleId: string,
    newRole: string,
    isCasual?: boolean
  ) => void;
  onToggleRoleCasual: (shiftId: string, roleId: string) => void;
  onUpdateStaffName: (
    shiftId: string,
    roleId: string,
    slotIndex: number,
    name: string
  ) => void;
  onAddRole: (shiftId: string) => void;
  onRemoveRole: (shiftId: string, roleId: string) => void;
  onAddShift: () => void;
  onRemoveShift: (shiftId: string) => void;
  onUpdateShiftField: (
    shiftId: string,
    field: 'startTime' | 'endTime' | 'label',
    value: string
  ) => void;
  onUpdateNotes: (notes: string) => void;
  onResetDefault: () => void;
  hasUnsavedChanges: boolean;
  hasFilledForm: boolean;
  isSubmitting: boolean;
  isDeletingSchedule: boolean;
  submitFeedback: string;
  onSubmitSchedule: () => void;
  onDeleteScheduleForm: () => void;
  onOpenUploadSchedule: () => void;
}

export function ScheduleTableView({
  schedule,
  outletConfig,
  onUpdateRoleCount,
  onUpdateRoleName,
  onToggleRoleCasual,
  onUpdateStaffName,
  onAddRole,
  onRemoveRole,
  onAddShift,
  onRemoveShift,
  onUpdateShiftField,
  onUpdateNotes,
  onResetDefault,
  hasUnsavedChanges,
  hasFilledForm,
  isSubmitting,
  isDeletingSchedule,
  submitFeedback,
  onSubmitSchedule,
  onDeleteScheduleForm,
  onOpenUploadSchedule,
}: ScheduleTableViewProps) {
  const [copiedExcel, setCopiedExcel] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const metrics = computeScheduleMetrics(schedule);
  const validation = evaluateDivisionFulfillment(outletConfig, schedule);

  const findStatusForRole = (
    roleName: string,
    isCasual: boolean
  ): DivisionStatusItem | undefined => {
    if (isCasual) {
      return validation.items.find((item) => item.isCasual);
    }
    const key = roleName.trim().toLowerCase();
    return validation.items.find(
      (item) => !item.isCasual && item.division.trim().toLowerCase() === key
    );
  };

  const handleCopyExcel = async () => {
    const tsv = generateExcelTSV(schedule);
    try {
      await navigator.clipboard.writeText(tsv);
      setCopiedExcel(true);
      setTimeout(() => setCopiedExcel(false), 2000);
    } catch {
      // Fallback copy
      const textarea = document.createElement('textarea');
      textarea.value = tsv;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedExcel(true);
      setTimeout(() => setCopiedExcel(false), 2000);
    }
  };

  const handleDownloadCSV = () => {
    const csv = generateCSV(schedule);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = `${schedule.outlet}_${schedule.dateLabel}`
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .toLowerCase();
    link.href = url;
    link.download = `working_schedule_${safeName}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Main Working Schedule Table Card */}
      <section className="print-only-full border border-slate-200 bg-white rounded-lg overflow-hidden">
        {/* Table Header & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Tabel Working Schedule
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              <span>{schedule.outlet || 'Outlet'}</span>
              <span aria-hidden="true" className="mx-1.5">
                ·
              </span>
              <span>{schedule.dateLabel || 'Tanggal belum diisi'}</span>
              <span aria-hidden="true" className="mx-1.5">
                ·
              </span>
              <span className="font-mono tabular-nums">
                {schedule.shifts.length} Gelombang Shift
              </span>
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenUploadSchedule}
              className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Unggah file jadwal untuk mengisi otomatis shift, data OFF per divisi, dan tanggal"
            >
              <Upload className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
              <span>Upload Schedule</span>
            </button>

            <button
              type="button"
              onClick={handleCopyExcel}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Salin format tabel untuk ditempel langsung ke Excel atau Google Sheets"
            >
              {copiedExcel ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span className="text-emerald-700">Tabel Tersalin</span>
                </>
              ) : (
                <>
                  <Sheet className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>Salin ke Excel</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadCSV}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Unduh CSV</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Cetak</span>
            </button>

            <button
              type="button"
              onClick={onResetDefault}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Kembalikan ke jadwal SH THE BARN 9 Jan 2027"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Print-only Summary Header */}
        <div className="hidden print:grid grid-cols-5 gap-4 border-b border-slate-300 bg-slate-50 px-5 py-3 text-xs">
          <div>
            <span className="text-slate-500 block">Staff In Charge</span>
            <span className="font-mono font-bold text-sm">{metrics.staffInCharge} Orang</span>
          </div>
          <div>
            <span className="text-slate-500 block">Staff Day Off (−)</span>
            <span className="font-mono font-bold text-sm">
              {metrics.offCount > 0 ? `${metrics.offCount} (${schedule.staffDayOff || '-'})` : schedule.staffDayOff || '-'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Staff Sick (−)</span>
            <span className="font-mono font-bold text-sm">
              {metrics.sickCount > 0 ? `${metrics.sickCount} (${schedule.staffSick || '-'})` : schedule.staffSick || '-'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Casual</span>
            <span className="font-mono font-bold text-sm">{metrics.casualCount} Orang</span>
          </div>
          <div>
            <span className="text-slate-500 block">Total Manpower</span>
            <span className="font-mono font-bold text-sm">{metrics.totalMp} Orang</span>
          </div>
        </div>

        {/* Live Division Fulfillment & Min. 1 Casual Validation Strip */}
        <div className="no-print border-b border-slate-200">
          {validation.hasExceeded ? (
            <div className="bg-rose-50/90 border-b border-rose-200 px-5 py-2.5 flex items-start gap-2.5 text-xs">
              <AlertTriangle
                className="h-4 w-4 text-rose-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="font-semibold text-rose-800">
                  MP Habis / Melebihi kuota pada:{' '}
                  <span className="font-bold">
                    {validation.exceededDivisions.join(', ')}
                  </span>
                </p>
                {validation.hasUnfulfilled && (
                  <p className="text-amber-800">
                    Belum terpenuhi:{' '}
                    {validation.unfulfilledDivisions.length > 0
                      ? validation.unfulfilledDivisions.join(', ')
                      : `Total MP outlet di bawah minimum`}
                  </p>
                )}
              </div>
            </div>
          ) : validation.hasUnfulfilled ? (
            <div className="bg-amber-50/80 border-b border-amber-200 px-5 py-2.5 flex items-start gap-2.5 text-xs">
              <AlertTriangle
                className="h-4 w-4 text-amber-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="font-semibold text-amber-900">
                  MP belum terpenuhi:{' '}
                  <span>
                    {validation.unfulfilledDivisions.length > 0
                      ? validation.unfulfilledDivisions.join(', ')
                      : 'Total MP di bawah minimum outlet'}
                  </span>
                </p>
                {validation.casualBelowMin && (
                  <p className="text-rose-700 font-medium">
                    Jumlah Casual wajib minimum {MIN_CASUAL_COUNT} orang per jadwal.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-emerald-50/60 border-b border-emerald-200 px-5 py-2 flex items-center gap-2 text-xs text-emerald-800 font-medium">
              <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>
                Seluruh MP divisi &amp; minimum {MIN_CASUAL_COUNT} Casual terpenuhi
              </span>
            </div>
          )}

          {validation.items.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50/50">
              {validation.items.map((item) => {
                const isCasualMinFail =
                  item.isCasual && item.scheduled < MIN_CASUAL_COUNT;
                return (
                  <div
                    key={`${item.division}-${item.isCasual}`}
                    className={`px-3.5 py-2 text-xs ${
                      item.status === 'exceeded' || isCasualMinFail
                        ? 'bg-rose-50/50'
                        : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-medium text-slate-700 truncate">
                        {item.division}
                        {item.isCasual ? ' (Min. 1)' : ''}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-slate-900 shrink-0">
                        {item.scheduled}/{item.effectiveLimit}
                      </span>
                    </div>
                    <div
                      className={`mt-0.5 text-[11px] truncate ${
                        item.status === 'exceeded' || isCasualMinFail
                          ? 'font-semibold text-rose-700'
                          : item.status === 'unfulfilled'
                            ? 'font-semibold text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {item.label}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Petunjuk Penginputan */}
        <div className="no-print border-b border-sky-200 bg-sky-50/70 px-5 py-3 flex items-start gap-2.5 text-xs text-slate-700">
          <Info className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold text-sky-950">Petunjuk Penginputan Working Schedule:</p>
            <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
              <li>
                <span className="font-semibold text-indigo-900">Ubah jam shift setiap menambah gelombang shift</span> (klik kotak jam masuk &amp; pulang pada header gelombang agar tidak sama).
              </li>
              <li>
                <span className="font-semibold text-rose-800">Jadwal OFF &amp; SICK bisa langsung ditentukan setiap tanggal</span> di menu <span className="font-semibold">Man Power Divisi</span> atau pada kartu Pengurang di atas.
              </li>
              <li>
                <span className="font-semibold text-teal-900">Isi Man Power sesuai jumlah man power Anda di setiap divisi</span> pada menu <span className="font-semibold">Man Power Divisi</span> agar validasi kuota akurat.
              </li>
            </ul>
          </div>
        </div>

        {/* Responsive High-Density Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="text-xs font-bold">
                <th className="py-2.5 pl-5 pr-3 whitespace-nowrap bg-indigo-50 text-indigo-900 border-b-2 border-indigo-200">
                  Jam Shift
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap bg-teal-50 text-teal-900 border-b-2 border-teal-200">
                  Posisi / Role
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap bg-amber-50 text-amber-900 border-b-2 border-amber-200">
                  Kategori
                </th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap bg-emerald-50 text-emerald-900 border-b-2 border-emerald-200">
                  Jumlah MP
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap bg-sky-50 text-sky-900 border-b-2 border-sky-200">
                  Nama Staff / PIC (Opsional)
                </th>
                <th className="no-print py-2.5 pl-3 pr-5 text-right whitespace-nowrap bg-slate-100 text-slate-700 border-b-2 border-slate-300">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {schedule.shifts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    Belum ada gelombang shift. Klik &ldquo;Tambah Gelombang Shift&rdquo; di bawah untuk mulai.
                  </td>
                </tr>
              ) : (
                schedule.shifts.map((shift) => {
                  const shiftTotal = getShiftTotal(shift);
                  return (
                    <ShiftGroupRows
                      key={shift.id}
                      shiftId={shift.id}
                      startTime={shift.startTime}
                      endTime={shift.endTime}
                      label={shift.label}
                      shiftTotal={shiftTotal}
                      roles={shift.roles}
                      divisionQuotas={outletConfig.divisionQuotas}
                      findStatusForRole={findStatusForRole}
                      onUpdateRoleCount={onUpdateRoleCount}
                      onUpdateRoleName={onUpdateRoleName}
                      onToggleRoleCasual={onToggleRoleCasual}
                      onUpdateStaffName={onUpdateStaffName}
                      onAddRole={onAddRole}
                      onRemoveRole={onRemoveRole}
                      onRemoveShift={onRemoveShift}
                      onUpdateShiftField={onUpdateShiftField}
                    />
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <td colSpan={3} className="py-3 pl-5 pr-3 text-xs sm:text-sm">
                  Total Keseluruhan ({metrics.staffInCharge} Staff · {metrics.casualCount} Casual)
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-base font-bold text-teal-800 whitespace-nowrap">
                  {metrics.totalMp} Orang
                </td>
                <td colSpan={2} className="py-3 pl-3 pr-5 text-xs font-mono tabular-nums text-rose-700">
                  Pengurang: OFF {metrics.offCount} ({schedule.staffDayOff || '-'}) · SICK {metrics.sickCount} ({schedule.staffSick || '-'})
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Bottom Toolbar: Add Shift, Notes & Submit */}
        <div className="no-print border-t border-slate-200 bg-slate-50/50 px-5 py-3.5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={onAddShift}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-dashed border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-teal-700 hover:text-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tambah Gelombang Shift</span>
            </button>

            <div className="flex-1 sm:max-w-md flex items-center gap-2">
              <label htmlFor="schedule-notes" className="text-xs font-medium text-slate-500 whitespace-nowrap">
                Catatan:
              </label>
              <input
                id="schedule-notes"
                type="text"
                value={schedule.notes}
                onChange={(e) => onUpdateNotes(e.target.value)}
                placeholder="Contoh: Briefing 08.45 di area depan..."
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
              />
            </div>
          </div>

          {/* Explicit Submit Bar */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3 ${
              hasUnsavedChanges
                ? 'border-amber-300 bg-amber-50/70'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="text-xs">
              {submitFeedback ? (
                <span className="font-semibold text-emerald-700 inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {submitFeedback}
                </span>
              ) : hasUnsavedChanges ? (
                <span className="font-semibold text-amber-900">
                  Ada perubahan pada {outletConfig.outletName} yang belum di-submit ke database.
                </span>
              ) : (
                <span className="text-slate-600">
                  Data {outletConfig.outletName} sudah sesuai dengan penyimpanan cloud.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasFilledForm && (
                confirmingDelete ? (
                  <div className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs">
                    <span className="font-semibold text-rose-900">
                      Hapus form tanggal ini?
                    </span>
                    <button
                      type="button"
                      disabled={isDeletingSchedule || isSubmitting}
                      onClick={() => {
                        setConfirmingDelete(false);
                        onDeleteScheduleForm();
                      }}
                      className="rounded bg-rose-700 px-2.5 py-1 font-semibold text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
                    >
                      {isDeletingSchedule ? 'Menghapus...' : 'Ya, Hapus'}
                    </button>
                    <button
                      type="button"
                      disabled={isDeletingSchedule}
                      onClick={() => setConfirmingDelete(false)}
                      className="rounded border border-slate-200 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    disabled={isSubmitting || isDeletingSchedule}
                    className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 transition-colors cursor-pointer"
                    title="Hapus draf / form pada tanggal yang sedang diisi ini saja"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {hasUnsavedChanges ? 'Hapus Draf Tanggal Ini' : 'Hapus Form Tanggal Ini'}
                    </span>
                  </button>
                )
              )}
              <button
                type="button"
                onClick={onSubmitSchedule}
                disabled={isSubmitting || isDeletingSchedule}
                className="inline-flex items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isSubmitting
                    ? 'Menyimpan...'
                    : `Submit Data ${outletConfig.outletName}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Role Distribution Breakdown Table */}
      <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Rekapitulasi Kebutuhan Per Posisi
          </h3>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {metrics.roleTotals.length} Posisi Aktif
          </span>
        </div>
        {metrics.roleTotals.length === 0 ? (
          <div className="px-5 py-6 text-center text-xs text-slate-500">
            Belum ada posisi terjadwal untuk tanggal dan outlet ini. Klik &ldquo;Isi Shift dari Kuota Divisi&rdquo; di atas atau &ldquo;Tambah Gelombang Shift&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            {metrics.roleTotals.map((rt) => {
              const roleStatus = findStatusForRole(rt.role, rt.isCasual);
              const isCasualMinFail =
                rt.isCasual && rt.count < MIN_CASUAL_COUNT;
              return (
                <div key={`${rt.role}-${rt.isCasual}`} className="p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600 truncate">
                      {rt.role}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        rt.isCasual ? 'text-amber-700' : 'text-slate-400'
                      }`}
                    >
                      {rt.isCasual ? 'Casual' : 'Staff'}
                    </span>
                  </div>
                  <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900">
                    {rt.count}{' '}
                    <span className="text-xs font-normal text-slate-500 font-sans">
                      Org
                    </span>
                  </div>
                  {roleStatus && (
                    <div
                      className={`no-print mt-0.5 text-[11px] truncate ${
                        roleStatus.status === 'exceeded' || isCasualMinFail
                          ? 'font-semibold text-rose-700'
                          : roleStatus.status === 'unfulfilled'
                            ? 'font-semibold text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {roleStatus.label}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

interface ShiftGroupRowsProps {
  shiftId: string;
  startTime: string;
  endTime: string;
  label: string;
  shiftTotal: number;
  roles: ScheduleData['shifts'][number]['roles'];
  divisionQuotas: OutletConfig['divisionQuotas'];
  findStatusForRole: (
    roleName: string,
    isCasual: boolean
  ) => DivisionStatusItem | undefined;
  onUpdateRoleCount: (shiftId: string, roleId: string, delta: number) => void;
  onUpdateRoleName: (
    shiftId: string,
    roleId: string,
    newRole: string,
    isCasual?: boolean
  ) => void;
  onToggleRoleCasual: (shiftId: string, roleId: string) => void;
  onUpdateStaffName: (
    shiftId: string,
    roleId: string,
    slotIndex: number,
    name: string
  ) => void;
  onAddRole: (shiftId: string) => void;
  onRemoveRole: (shiftId: string, roleId: string) => void;
  onRemoveShift: (shiftId: string) => void;
  onUpdateShiftField: (
    shiftId: string,
    field: 'startTime' | 'endTime' | 'label',
    value: string
  ) => void;
}

function ShiftGroupRows({
  shiftId,
  startTime,
  endTime,
  label,
  shiftTotal,
  roles,
  divisionQuotas,
  findStatusForRole,
  onUpdateRoleCount,
  onUpdateRoleName,
  onToggleRoleCasual,
  onUpdateStaffName,
  onAddRole,
  onRemoveRole,
  onRemoveShift,
  onUpdateShiftField,
}: ShiftGroupRowsProps) {
  const uniqueDivisions = divisionQuotas.filter(
    (div, index, arr) =>
      div.division.trim().length > 0 &&
      arr.findIndex(
        (d) =>
          d.division.trim().toLowerCase() ===
            div.division.trim().toLowerCase() && d.isCasual === div.isCasual
      ) === index
  );
  return (
    <>
      {/* Wave Subheader Row */}
      <tr className="bg-slate-50/90 border-t border-slate-200">
        <td colSpan={6} className="py-2 px-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-bold text-slate-900">
                <input
                  aria-label="Jam masuk shift"
                  type="text"
                  value={startTime}
                  onChange={(e) =>
                    onUpdateShiftField(shiftId, 'startTime', e.target.value)
                  }
                  className="w-16 rounded border border-indigo-200 bg-white px-1.5 py-0.5 text-center font-mono font-bold text-indigo-950 focus:border-teal-700 focus:outline-none"
                  title="Klik untuk ubah jam masuk shift"
                />
              </span>
              <span className="text-slate-400">–</span>
              <input
                aria-label="Jam pulang shift"
                type="text"
                value={endTime}
                onChange={(e) =>
                  onUpdateShiftField(shiftId, 'endTime', e.target.value)
                }
                placeholder="17.00"
                className="w-16 rounded border border-indigo-200 bg-white px-1.5 py-0.5 text-center font-mono text-indigo-900 focus:border-teal-700 focus:outline-none"
                title="Klik untuk ubah jam pulang shift"
              />
              <span className="no-print text-[11px] font-medium text-indigo-700">
                (Ubah jam shift)
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <input
                aria-label="Label gelombang shift"
                type="text"
                value={label}
                onChange={(e) =>
                  onUpdateShiftField(shiftId, 'label', e.target.value)
                }
                placeholder="Keterangan Shift"
                className="w-32 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-teal-700 focus:outline-none font-medium text-slate-700"
              />
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="font-mono tabular-nums font-semibold text-teal-800">
                {shiftTotal} Orang
              </span>
            </div>

            <div className="no-print flex items-center gap-2">
              <button
                type="button"
                onClick={() => onAddRole(shiftId)}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-teal-800 hover:bg-teal-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Tambah Posisi</span>
              </button>
              <button
                type="button"
                onClick={() => onRemoveShift(shiftId)}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors whitespace-nowrap cursor-pointer"
                title="Hapus gelombang shift ini"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                <span className="sr-only">Hapus shift</span>
              </button>
            </div>
          </div>
        </td>
      </tr>

      {/* Role Rows inside Shift */}
      {roles.map((item) => {
        const statusItem = findStatusForRole(item.role, item.isCasual);
        const isExceeded = statusItem?.status === 'exceeded';
        const isCasualMinFail =
          item.isCasual &&
          statusItem !== undefined &&
          statusItem.scheduled < MIN_CASUAL_COUNT;
        const matchedDivision =
          uniqueDivisions.find(
            (d) =>
              d.division.trim().toLowerCase() ===
                item.role.trim().toLowerCase() && d.isCasual === item.isCasual
          ) ||
          uniqueDivisions.find(
            (d) =>
              d.division.trim().toLowerCase() === item.role.trim().toLowerCase()
          );
        const selectValue = matchedDivision
          ? matchedDivision.id
          : item.role.trim()
            ? `__custom__${item.role}`
            : '';

        return (
        <tr
          key={item.id}
          className={`transition-colors group ${
            isExceeded
              ? 'bg-rose-50/40 hover:bg-rose-50/70'
              : 'hover:bg-slate-50/60'
          }`}
        >
          <td className="py-2.5 pl-5 pr-3 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
            {startTime}
          </td>
          <td className="py-2.5 px-3">
            <select
              aria-label="Pilih posisi dari Man Power"
              value={selectValue}
              onChange={(e) => {
                const chosen = uniqueDivisions.find(
                  (d) => d.id === e.target.value
                );
                if (chosen) {
                  onUpdateRoleName(
                    shiftId,
                    item.id,
                    chosen.division,
                    chosen.isCasual
                  );
                }
              }}
              className={`no-print w-full min-w-[140px] rounded border border-slate-200 bg-white px-2 py-1 text-sm focus:border-teal-700 focus:outline-none cursor-pointer ${
                item.isCasual
                  ? 'font-semibold text-amber-800'
                  : 'font-medium text-slate-900'
              }`}
            >
              {uniqueDivisions.length === 0 && !item.role.trim() && (
                <option value="" disabled>
                  Belum ada divisi Man Power
                </option>
              )}
              {!matchedDivision && item.role.trim() && (
                <option value={`__custom__${item.role}`}>
                  {item.role} (Belum terdaftar di Man Power)
                </option>
              )}
              {uniqueDivisions.map((div) => (
                <option key={div.id} value={div.id}>
                  {div.division}
                  {div.isCasual && !/casual/i.test(div.division)
                    ? ' (Casual)'
                    : ''}
                </option>
              ))}
            </select>
            <span
              className={`hidden print:inline text-sm ${
                item.isCasual
                  ? 'font-semibold text-amber-800'
                  : 'font-medium text-slate-900'
              }`}
            >
              {item.role}
            </span>
            {statusItem && (
              <div
                className={`no-print mt-0.5 text-[11px] font-mono tabular-nums ${
                  isExceeded || isCasualMinFail
                    ? 'font-semibold text-rose-700'
                    : statusItem.status === 'unfulfilled'
                      ? 'font-semibold text-amber-700'
                      : 'text-slate-400'
                }`}
              >
                Total divisi {statusItem.scheduled}/{statusItem.effectiveLimit} · {statusItem.label}
              </div>
            )}
          </td>
          <td className="py-2.5 px-3 whitespace-nowrap">
            <button
              type="button"
              onClick={() => onToggleRoleCasual(shiftId, item.id)}
              className={`no-print text-xs font-medium px-2 py-1 rounded border transition-colors cursor-pointer ${
                item.isCasual
                  ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
              title="Klik untuk ubah antara Staff In Charge dan Casual"
            >
              {item.isCasual ? 'Casual' : 'Staff'}
            </button>
            <span className="hidden print:inline text-xs font-medium text-slate-700">
              {item.isCasual ? 'Casual' : 'Staff'}
            </span>
          </td>
          <td className="py-2.5 px-3 text-right whitespace-nowrap">
            <div className="inline-flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateRoleCount(shiftId, item.id, -1)}
                disabled={item.count <= 0}
                aria-label={`Kurangi jumlah ${item.role}`}
                className="no-print h-6 w-6 inline-flex items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <Minus className="h-3 w-3" aria-hidden="true" />
              </button>
              <span className="font-mono tabular-nums font-semibold text-slate-900 w-6 text-center">
                {item.count}
              </span>
              <button
                type="button"
                onClick={() => onUpdateRoleCount(shiftId, item.id, 1)}
                aria-label={`Tambah jumlah ${item.role}`}
                className="no-print h-6 w-6 inline-flex items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </td>
          <td className="py-2.5 px-3">
            {item.count > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: item.count }).map((_, slotIdx) => (
                  <input
                    key={slotIdx}
                    type="text"
                    value={item.staffNames[slotIdx] || ''}
                    onChange={(e) =>
                      onUpdateStaffName(
                        shiftId,
                        item.id,
                        slotIdx,
                        e.target.value
                      )
                    }
                    placeholder={`Nama ${slotIdx + 1}`}
                    className="w-24 sm:w-28 rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none print:border-0 print:px-0 print:w-auto"
                  />
                ))}
              </div>
            ) : (
              <span className="text-xs text-slate-400">—</span>
            )}
          </td>
          <td className="no-print py-2.5 pl-3 pr-5 text-right">
            <button
              type="button"
              onClick={() => onRemoveRole(shiftId, item.id)}
              aria-label={`Hapus posisi ${item.role}`}
              className="p-1.5 rounded text-slate-400 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </td>
        </tr>
        );
      })}
    </>
  );
}
