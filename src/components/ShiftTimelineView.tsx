import { ScheduleData } from '../types/schedule';
import {
  computeScheduleMetrics,
  formatAssignedNames,
  getShiftTotal,
  timeToDecimalHours,
} from '../utils/scheduleDefaults';

interface ShiftTimelineViewProps {
  schedule: ScheduleData;
}

const TIMELINE_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];

export function ShiftTimelineView({ schedule }: ShiftTimelineViewProps) {
  const metrics = computeScheduleMetrics(schedule);
  const minHour = 8;
  const maxHour = 22;
  const totalSpan = maxHour - minHour;

  const getCumulativeAtHour = (hour: number) => {
    let active = 0;
    for (const shift of schedule.shifts) {
      const start = timeToDecimalHours(shift.startTime);
      const end = shift.endTime ? timeToDecimalHours(shift.endTime) : start + 8;
      if (hour >= start && hour < end) {
        active += getShiftTotal(shift);
      }
    }
    return active;
  };

  return (
    <div className="space-y-6">
      <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Timeline Cakupan Shift &amp; Kekuatan Floor
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              <span>{schedule.outlet}</span>
              <span aria-hidden="true" className="mx-1.5">
                ·
              </span>
              <span>{schedule.dateLabel}</span>
              <span aria-hidden="true" className="mx-1.5">
                ·
              </span>
              <span>Total {metrics.totalMp} Orang</span>
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-teal-700" aria-hidden="true" />
              <span>Staff In Charge</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" aria-hidden="true" />
              <span>Termasuk Casual</span>
            </span>
          </div>
        </div>

        <div className="overflow-x-auto p-5">
          <div className="min-w-[760px]">
            {/* Hour Header */}
            <div className="grid grid-cols-[200px_1fr] border-b border-slate-200 pb-2 mb-3">
              <div className="text-xs font-semibold text-slate-500">
                Gelombang Shift
              </div>
              <div className="grid grid-cols-14 text-center font-mono tabular-nums text-[11px] text-slate-500">
                {TIMELINE_HOURS.slice(0, -1).map((h) => (
                  <div key={h} className="border-l border-slate-100">
                    {String(h).padStart(2, '0')}.00
                  </div>
                ))}
              </div>
            </div>

            {/* Shift Bars */}
            <div className="space-y-4">
              {schedule.shifts.map((shift) => {
                const startDec = Math.max(
                  minHour,
                  Math.min(maxHour - 1, timeToDecimalHours(shift.startTime))
                );
                const endDecRaw = shift.endTime
                  ? timeToDecimalHours(shift.endTime)
                  : startDec + 8;
                const endDec = Math.max(startDec + 1, Math.min(maxHour, endDecRaw));
                const leftPct = ((startDec - minHour) / totalSpan) * 100;
                const widthPct = ((endDec - startDec) / totalSpan) * 100;

                const total = getShiftTotal(shift);
                const casualCount = shift.roles
                  .filter((r) => r.isCasual)
                  .reduce((s, r) => s + r.count, 0);
                const staffCount = total - casualCount;

                return (
                  <div
                    key={shift.id}
                    className="grid grid-cols-[200px_1fr] items-center gap-3"
                  >
                    <div className="pr-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                          {shift.startTime}
                          {shift.endTime ? `–${shift.endTime}` : ''}
                        </span>
                        <span className="font-mono tabular-nums text-xs font-semibold text-teal-800">
                          {total} Org
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {shift.label || 'Shift'} · {staffCount} Staff, {casualCount} Casual
                      </div>
                    </div>

                    <div className="relative h-12 rounded-md border border-slate-200 bg-slate-50/70">
                      {/* Grid vertical markers */}
                      <div className="absolute inset-0 grid grid-cols-14 pointer-events-none">
                        {TIMELINE_HOURS.slice(0, -1).map((h) => (
                          <div key={h} className="border-l border-slate-200/60 h-full" />
                        ))}
                      </div>

                      {/* Bar */}
                      <div
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        className="absolute top-1.5 bottom-1.5 rounded bg-teal-700 text-white px-2.5 flex items-center justify-between overflow-hidden"
                      >
                        <span className="text-xs font-medium truncate">
                          {shift.roles
                            .filter((r) => r.count > 0)
                            .map((r) => {
                              const names = formatAssignedNames(r.staffNames);
                              return `${r.count} ${r.role}${names ? ` (${names})` : ''}`;
                            })
                            .join(', ')}
                        </span>
                        {casualCount > 0 && (
                          <span className="ml-2 shrink-0 rounded-xs bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-950">
                            +{casualCount}C
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Hourly Floor Strength */}
            <div className="mt-6 pt-4 border-t border-slate-200 grid grid-cols-[200px_1fr] items-center">
              <div className="text-xs font-semibold text-slate-700">
                Manpower Aktif per Jam
              </div>
              <div className="grid grid-cols-14 text-center">
                {TIMELINE_HOURS.slice(0, -1).map((h) => {
                  const count = getCumulativeAtHour(h);
                  return (
                    <div
                      key={h}
                      className={`py-1.5 border-l border-slate-200 font-mono tabular-nums text-xs font-bold ${
                        count >= metrics.totalMp
                          ? 'bg-teal-50 text-teal-800'
                          : count > 0
                            ? 'text-slate-800'
                            : 'text-slate-300'
                      }`}
                    >
                      {count}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
