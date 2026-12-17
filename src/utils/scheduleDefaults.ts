import {
  DivisionDeduction,
  DivisionQuota,
  OutletConfig,
  OutletDefinition,
  OutletId,
  RoleAllocation,
  ScheduleData,
  ShiftWave,
  WaFormatOptions,
} from '../types/schedule';

export const DEFAULT_DATE_KEY = '2027-01-09';
export const DEFAULT_MIN_OUTLET_MP = 13;
export const MIN_CASUAL_COUNT = 1;

export const OUTLETS: OutletDefinition[] = [
  { id: 'sh-the-barn', name: 'SH THE BARN', shortCode: 'BRN' },
  { id: 'sh-kemang', name: 'SH KEMANG', shortCode: 'KMG' },
  { id: 'sh-cipete', name: 'SH CIPETE', shortCode: 'CPT' },
  { id: 'sh-smb', name: 'SH SMB', shortCode: 'SMB' },
  { id: 'sh-lebak-bulus', name: 'SH LEBAK BULUS', shortCode: 'LBL' },
  { id: 'sh-bintaro', name: 'SH BINTARO', shortCode: 'BTR' },
  { id: 'sh-cibubur', name: 'SH CIBUBUR', shortCode: 'CBR' },
];

const MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const DAYS_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export function formatDateKeyToLabel(dateKey: string): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateKey;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(year, monthIdx, day);
  if (Number.isNaN(dt.getTime())) return dateKey;
  const monthName = MONTHS_ID[dt.getMonth()] || '';
  const dayName = DAYS_ID[dt.getDay()] || '';
  return `${dt.getDate()} ${monthName} ${dt.getFullYear()} / ${dayName}`;
}

export function makeScheduleId(dateKey: string, outletId: OutletId): string {
  return `${dateKey}__${outletId}`;
}

function createStandardQuotas(
  leader: number,
  greeter: number,
  cashier: number,
  foodChecker: number,
  waiter: number,
  casual: number
): DivisionQuota[] {
  return [
    { id: 'div-leader', division: 'Leader', targetCount: leader, isCasual: false },
    { id: 'div-greeter', division: 'Greeter', targetCount: greeter, isCasual: false },
    { id: 'div-cashier', division: 'Cashier', targetCount: cashier, isCasual: false },
    { id: 'div-foodchecker', division: 'Food Checker', targetCount: foodChecker, isCasual: false },
    { id: 'div-waiter', division: 'Waiter', targetCount: waiter, isCasual: false },
    { id: 'div-casual', division: 'Casual', targetCount: casual, isCasual: true },
  ];
}

export const DEFAULT_OUTLET_CONFIGS: Record<string, OutletConfig> = {
  'sh-the-barn': {
    outletId: 'sh-the-barn',
    outletName: 'SH THE BARN',
    minOutletMp: DEFAULT_MIN_OUTLET_MP,
    divisionQuotas: createStandardQuotas(2, 2, 2, 1, 3, 4),
  },
  'sh-kemang': {
    outletId: 'sh-kemang',
    outletName: 'SH KEMANG',
    minOutletMp: DEFAULT_MIN_OUTLET_MP,
    divisionQuotas: createStandardQuotas(2, 2, 2, 1, 4, 2),
  },
  'sh-cipete': {
    outletId: 'sh-cipete',
    outletName: 'SH CIPETE',
    minOutletMp: DEFAULT_MIN_OUTLET_MP,
    divisionQuotas: createStandardQuotas(2, 1, 2, 1, 4, 3),
  },
  'sh-smb': {
    outletId: 'sh-smb',
    outletName: 'SH SMB',
    minOutletMp: DEFAULT_MIN_OUTLET_MP,
    divisionQuotas: createStandardQuotas(2, 2, 2, 1, 4, 2),
  },
  'sh-lebak-bulus': {
    outletId: 'sh-lebak-bulus',
    outletName: 'SH LEBAK BULUS',
    minOutletMp: DEFAULT_MIN_OUTLET_MP,
    divisionQuotas: createStandardQuotas(2, 1, 2, 1, 4, 3),
  },
  'sh-bintaro': {
    outletId: 'sh-bintaro',
    outletName: 'SH BINTARO',
    minOutletMp: DEFAULT_MIN_OUTLET_MP,
    divisionQuotas: createStandardQuotas(2, 2, 2, 1, 4, 2),
  },
  'sh-cibubur': {
    outletId: 'sh-cibubur',
    outletName: 'SH CIBUBUR',
    minOutletMp: DEFAULT_MIN_OUTLET_MP,
    divisionQuotas: createStandardQuotas(2, 1, 2, 1, 4, 3),
  },
};

export const VALID_OUTLET_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

export function isDefaultOutletId(outletId: string): boolean {
  return OUTLETS.some((o) => o.id === outletId);
}

export function createOutletIdFromName(
  name: string,
  existingIds: Iterable<string>
): string {
  const taken = new Set(existingIds);
  const baseSlug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  const root = baseSlug || `outlet-${Date.now()}`;
  let candidate = root;
  let counter = 2;
  while (taken.has(candidate)) {
    const suffix = `-${counter}`;
    candidate = `${root.slice(0, 64 - suffix.length)}${suffix}`;
    counter += 1;
  }
  return candidate;
}

export function createDefaultOutletConfig(
  outletId: OutletId,
  outletName: string,
  minOutletMp: number = DEFAULT_MIN_OUTLET_MP
): OutletConfig {
  return {
    outletId,
    outletName: outletName.trim().slice(0, 80) || 'OUTLET BARU',
    minOutletMp: Math.max(0, Math.min(500, Math.round(minOutletMp) || DEFAULT_MIN_OUTLET_MP)),
    divisionQuotas: createStandardQuotas(2, 1, 2, 1, 4, 3),
  };
}

export function getOrderedOutlets(
  outletConfigs: Record<OutletId, OutletConfig>
): OutletConfig[] {
  const defaultIds = OUTLETS.map((o) => o.id);
  const result: OutletConfig[] = [];

  for (const def of OUTLETS) {
    result.push(outletConfigs[def.id] || DEFAULT_OUTLET_CONFIGS[def.id]);
  }

  const customOutlets = Object.values(outletConfigs)
    .filter((cfg) => cfg && !defaultIds.includes(cfg.outletId))
    .sort((a, b) => a.outletName.localeCompare(b.outletName));

  return [...result, ...customOutlets];
}

export const DEFAULT_SCHEDULE: ScheduleData = {
  dateKey: DEFAULT_DATE_KEY,
  outletId: 'sh-the-barn',
  outlet: 'SH THE BARN',
  dateLabel: '9 Jan 2027 / Sabtu',
  offCount: 0,
  sickCount: 0,
  staffDayOff: '-',
  staffSick: '-',
  divisionDeductions: [],
  notes: '',
  shifts: [
    {
      id: 'shift-0900',
      startTime: '9.00',
      endTime: '17.00',
      label: 'Opening',
      roles: [
        {
          id: 'role-0900-leader',
          role: 'Leader',
          count: 1,
          isCasual: false,
          staffNames: [''],
          notes: '',
        },
        {
          id: 'role-0900-greeter',
          role: 'Greeter',
          count: 1,
          isCasual: false,
          staffNames: [''],
          notes: '',
        },
        {
          id: 'role-0900-casual',
          role: 'Casual',
          count: 1,
          isCasual: true,
          staffNames: [''],
          notes: '',
        },
      ],
    },
    {
      id: 'shift-1100',
      startTime: '11.00',
      endTime: '19.00',
      label: 'Mid Shift',
      roles: [
        {
          id: 'role-1100-cashier',
          role: 'Cashier',
          count: 1,
          isCasual: false,
          staffNames: [''],
          notes: '',
        },
        {
          id: 'role-1100-foodchecker',
          role: 'Food Checker',
          count: 1,
          isCasual: false,
          staffNames: [''],
          notes: '',
        },
        {
          id: 'role-1100-waiter',
          role: 'Waiter',
          count: 2,
          isCasual: false,
          staffNames: ['', ''],
          notes: '',
        },
        {
          id: 'role-1100-casual',
          role: 'Casual',
          count: 1,
          isCasual: true,
          staffNames: [''],
          notes: '',
        },
      ],
    },
    {
      id: 'shift-1200',
      startTime: '12.00',
      endTime: '20.00',
      label: 'Peak & Closing',
      roles: [
        {
          id: 'role-1200-leader',
          role: 'Leader',
          count: 1,
          isCasual: false,
          staffNames: [''],
          notes: '',
        },
        {
          id: 'role-1200-cashier',
          role: 'Cashier',
          count: 1,
          isCasual: false,
          staffNames: [''],
          notes: '',
        },
        {
          id: 'role-1200-greeter',
          role: 'Greeter',
          count: 1,
          isCasual: false,
          staffNames: [''],
          notes: '',
        },
        {
          id: 'role-1200-waiter',
          role: 'Waiter',
          count: 1,
          isCasual: false,
          staffNames: [''],
          notes: '',
        },
        {
          id: 'role-1200-casual',
          role: 'Casual',
          count: 2,
          isCasual: true,
          staffNames: ['', ''],
          notes: '',
        },
      ],
    },
  ],
};

export function createBlankSchedule(
  dateKey: string,
  config: OutletConfig
): ScheduleData {
  return {
    dateKey,
    outletId: config.outletId,
    outlet: config.outletName,
    dateLabel: formatDateKeyToLabel(dateKey),
    offCount: 0,
    sickCount: 0,
    staffDayOff: '-',
    staffSick: '-',
    divisionDeductions: [],
    notes: '',
    shifts: [],
  };
}

export function getDivisionDeduction(
  schedule: ScheduleData,
  divisionName: string
): DivisionDeduction {
  const key = divisionName.trim().toLowerCase();
  const found = (schedule.divisionDeductions || []).find(
    (d) => d.division.trim().toLowerCase() === key
  );
  return found || { division: divisionName, off: 0, sick: 0 };
}

/**
 * Distributes an outlet's division quotas (minus any OFF & SICK deductions)
 * into 3 standard shift waves (9.00, 11.00, 12.00), and automatically increases
 * Casual backup so total MP is always at least config.minOutletMp (default 13).
 */
export function createScheduleFromOutletConfig(
  dateKey: string,
  config: OutletConfig,
  existingSchedule?: ScheduleData
): ScheduleData {
  const wave0900: RoleAllocation[] = [];
  const wave1100: RoleAllocation[] = [];
  const wave1200: RoleAllocation[] = [];

  const offCount = existingSchedule?.offCount ?? 0;
  const sickCount = existingSchedule?.sickCount ?? 0;
  const deductions = existingSchedule?.divisionDeductions ?? [];
  const hasPerDivDeductions = deductions.some((d) => d.off > 0 || d.sick > 0);
  const minOutletMp =
    typeof config.minOutletMp === 'number'
      ? config.minOutletMp
      : DEFAULT_MIN_OUTLET_MP;

  let remainingGlobalDeduction = hasPerDivDeductions ? 0 : offCount + sickCount;

  // First calculate effective regular staff per division
  let totalEffectiveStaff = 0;
  let baseCasualTarget = 0;
  const resolvedStaffQuotas: Array<{ division: string; qty: number }> = [];

  config.divisionQuotas.forEach((quota) => {
    let qty = Math.max(0, Number(quota.targetCount) || 0);
    if (quota.isCasual) {
      baseCasualTarget += qty;
      return;
    }

    if (hasPerDivDeductions) {
      const divDed = getDivisionDeduction(
        existingSchedule as ScheduleData,
        quota.division
      );
      qty = Math.max(0, qty - divDed.off - divDed.sick);
    } else if (remainingGlobalDeduction > 0) {
      const deduct = Math.min(qty, remainingGlobalDeduction);
      qty -= deduct;
      remainingGlobalDeduction -= deduct;
    }

    totalEffectiveStaff += qty;
    if (qty > 0) {
      resolvedStaffQuotas.push({ division: quota.division, qty });
    }
  });

  // Casual acts as backup when staff are OFF/SICK so total MP stays >= minOutletMp (13) and minimum 1 Casual
  const requiredBackupCasual = Math.max(
    MIN_CASUAL_COUNT,
    minOutletMp - totalEffectiveStaff
  );
  const resolvedCasualCount = Math.max(
    MIN_CASUAL_COUNT,
    baseCasualTarget,
    requiredBackupCasual
  );

  const distributeIntoWaves = (
    division: string,
    qty: number,
    isCasual: boolean,
    idx: number
  ) => {
    if (qty <= 0) return;
    let c1 = 0;
    let c2 = 0;
    let c3 = 0;

    if (qty === 1) {
      c2 = 1;
    } else if (qty === 2) {
      if (
        division.toLowerCase().includes('leader') ||
        division.toLowerCase().includes('greeter')
      ) {
        c1 = 1;
        c3 = 1;
      } else {
        c2 = 1;
        c3 = 1;
      }
    } else {
      c1 = Math.floor(qty / 3);
      c2 = Math.floor(qty / 3);
      c3 = qty - c1 - c2;
      if (c1 === 0 && qty >= 3) {
        c1 = 1;
        c3 -= 1;
      }
    }

    if (c1 > 0) {
      wave0900.push({
        id: `role-0900-${idx}-${Date.now()}`,
        role: division,
        count: c1,
        isCasual,
        staffNames: Array.from({ length: c1 }, () => ''),
        notes: '',
      });
    }
    if (c2 > 0) {
      wave1100.push({
        id: `role-1100-${idx}-${Date.now()}`,
        role: division,
        count: c2,
        isCasual,
        staffNames: Array.from({ length: c2 }, () => ''),
        notes: '',
      });
    }
    if (c3 > 0) {
      wave1200.push({
        id: `role-1200-${idx}-${Date.now()}`,
        role: division,
        count: c3,
        isCasual,
        staffNames: Array.from({ length: c3 }, () => ''),
        notes: '',
      });
    }
  };

  resolvedStaffQuotas.forEach((item, idx) => {
    distributeIntoWaves(item.division, item.qty, false, idx);
  });

  if (resolvedCasualCount > 0) {
    distributeIntoWaves(
      'Casual',
      resolvedCasualCount,
      true,
      resolvedStaffQuotas.length + 1
    );
  }

  const shifts: ShiftWave[] = [];
  if (wave0900.length > 0) {
    shifts.push({
      id: `shift-0900-${Date.now()}`,
      startTime: '9.00',
      endTime: '17.00',
      label: 'Opening',
      roles: wave0900,
    });
  }
  if (wave1100.length > 0) {
    shifts.push({
      id: `shift-1100-${Date.now() + 1}`,
      startTime: '11.00',
      endTime: '19.00',
      label: 'Mid Shift',
      roles: wave1100,
    });
  }
  if (wave1200.length > 0) {
    shifts.push({
      id: `shift-1200-${Date.now() + 2}`,
      startTime: '12.00',
      endTime: '20.00',
      label: 'Peak & Closing',
      roles: wave1200,
    });
  }

  return {
    dateKey,
    outletId: config.outletId,
    outlet: config.outletName,
    dateLabel: existingSchedule?.dateLabel || formatDateKeyToLabel(dateKey),
    offCount,
    sickCount,
    staffDayOff: existingSchedule?.staffDayOff || '-',
    staffSick: existingSchedule?.staffSick || '-',
    divisionDeductions: deductions,
    notes: existingSchedule?.notes || '',
    shifts,
  };
}

export interface ScheduleMetrics {
  staffInCharge: number;
  casualCount: number;
  totalMp: number;
  offCount: number;
  sickCount: number;
  totalDeductions: number;
  roleTotals: Array<{ role: string; count: number; isCasual: boolean }>;
}

export function computeScheduleMetrics(data: ScheduleData): ScheduleMetrics {
  let staffInCharge = 0;
  let casualCount = 0;
  const roleMap = new Map<
    string,
    { role: string; count: number; isCasual: boolean }
  >();

  for (const shift of data.shifts) {
    for (const item of shift.roles) {
      const qty = Math.max(0, Number(item.count) || 0);
      if (item.isCasual) {
        casualCount += qty;
      } else {
        staffInCharge += qty;
      }
      const key = `${item.role.trim().toLowerCase()}__${item.isCasual ? 'casual' : 'staff'}`;
      const existing = roleMap.get(key);
      if (existing) {
        existing.count += qty;
      } else {
        roleMap.set(key, {
          role: item.role.trim() || 'Lainnya',
          count: qty,
          isCasual: item.isCasual,
        });
      }
    }
  }

  const offCount = Math.max(0, Number(data.offCount) || 0);
  const sickCount = Math.max(0, Number(data.sickCount) || 0);

  return {
    staffInCharge,
    casualCount,
    totalMp: staffInCharge + casualCount,
    offCount,
    sickCount,
    totalDeductions: offCount + sickCount,
    roleTotals: Array.from(roleMap.values()),
  };
}

export function computeOutletQuotaMetrics(
  config: OutletConfig,
  schedule?: ScheduleData
) {
  let staffTarget = 0;
  let casualTarget = 0;
  for (const q of config.divisionQuotas) {
    const qty = Math.max(0, Number(q.targetCount) || 0);
    if (q.isCasual) {
      casualTarget += qty;
    } else {
      staffTarget += qty;
    }
  }

  const minOutletMp =
    typeof config.minOutletMp === 'number'
      ? config.minOutletMp
      : DEFAULT_MIN_OUTLET_MP;
  const offCount = Math.max(0, Number(schedule?.offCount) || 0);
  const sickCount = Math.max(0, Number(schedule?.sickCount) || 0);
  const totalDeductions = offCount + sickCount;
  const totalTarget = staffTarget + casualTarget;

  // OFF and SICK reduce effective regular staff
  const effectiveStaffTarget = Math.max(0, staffTarget - totalDeductions);
  // Casual acts as backup so total MP stays >= minOutletMp (default 13) and minimum 1 Casual
  const requiredCasualBackup = Math.max(
    MIN_CASUAL_COUNT,
    minOutletMp - effectiveStaffTarget
  );
  const effectiveTotalTarget = Math.max(
    minOutletMp,
    effectiveStaffTarget + requiredCasualBackup
  );

  return {
    staffTarget,
    casualTarget,
    totalTarget,
    minOutletMp,
    minCasualCount: MIN_CASUAL_COUNT,
    offCount,
    sickCount,
    totalDeductions,
    effectiveStaffTarget,
    requiredCasualBackup,
    effectiveTotalTarget,
  };
}

export type DivisionFulfillmentStatus = 'fulfilled' | 'unfulfilled' | 'exceeded';

export interface DivisionStatusItem {
  division: string;
  isCasual: boolean;
  quotaRaw: number;
  off: number;
  sick: number;
  effectiveLimit: number;
  minRequired: number;
  scheduled: number;
  delta: number;
  status: DivisionFulfillmentStatus;
  label: string;
}

export interface ScheduleValidationSummary {
  items: DivisionStatusItem[];
  hasExceeded: boolean;
  hasUnfulfilled: boolean;
  casualBelowMin: boolean;
  exceededDivisions: string[];
  unfulfilledDivisions: string[];
  overallStatus: DivisionFulfillmentStatus;
}

export function evaluateDivisionFulfillment(
  config: OutletConfig,
  schedule: ScheduleData
): ScheduleValidationSummary {
  const quotaMetrics = computeOutletQuotaMetrics(config, schedule);
  const schedMetrics = computeScheduleMetrics(schedule);
  const deductions = schedule.divisionDeductions || [];
  const hasPerDivDeductions = deductions.some((d) => d.off > 0 || d.sick > 0);

  const items: DivisionStatusItem[] = [];
  const matchedRoleKeys = new Set<string>();

  for (const div of config.divisionQuotas) {
    const key = div.division.trim().toLowerCase();
    matchedRoleKeys.add(`${key}__${div.isCasual ? 'casual' : 'staff'}`);

    let scheduled = 0;
    for (const shift of schedule.shifts) {
      for (const role of shift.roles) {
        if (div.isCasual) {
          if (role.isCasual) {
            scheduled += Math.max(0, Number(role.count) || 0);
          }
        } else if (
          !role.isCasual &&
          role.role.trim().toLowerCase() === key
        ) {
          scheduled += Math.max(0, Number(role.count) || 0);
        }
      }
    }

    if (div.isCasual) {
      const minRequired = Math.max(
        MIN_CASUAL_COUNT,
        quotaMetrics.requiredCasualBackup
      );
      const effectiveLimit = Math.max(
        MIN_CASUAL_COUNT,
        div.targetCount,
        minRequired
      );
      let status: DivisionFulfillmentStatus = 'fulfilled';
      let label = 'Terpenuhi';
      let delta = 0;

      if (scheduled < MIN_CASUAL_COUNT) {
        status = 'unfulfilled';
        delta = scheduled - MIN_CASUAL_COUNT;
        label = `Belum Terpenuhi (Min. ${MIN_CASUAL_COUNT} Casual)`;
      } else if (scheduled < minRequired) {
        status = 'unfulfilled';
        delta = scheduled - minRequired;
        label = `Belum Terpenuhi (Kurang ${minRequired - scheduled})`;
      } else if (scheduled > effectiveLimit) {
        status = 'exceeded';
        delta = scheduled - effectiveLimit;
        label = `MP Habis (+${delta})`;
      }

      items.push({
        division: div.division,
        isCasual: true,
        quotaRaw: div.targetCount,
        off: 0,
        sick: 0,
        effectiveLimit,
        minRequired,
        scheduled,
        delta,
        status,
        label,
      });
    } else {
      const ded = getDivisionDeduction(schedule, div.division);
      const effectiveLimit = hasPerDivDeductions
        ? Math.max(0, div.targetCount - ded.off - ded.sick)
        : Math.max(0, div.targetCount);
      const delta = scheduled - effectiveLimit;

      let status: DivisionFulfillmentStatus = 'fulfilled';
      let label = 'Terpenuhi';
      if (delta > 0) {
        status = 'exceeded';
        label = `MP Habis (+${delta})`;
      } else if (delta < 0) {
        status = 'unfulfilled';
        label = `Belum Terpenuhi (${delta})`;
      }

      items.push({
        division: div.division,
        isCasual: false,
        quotaRaw: div.targetCount,
        off: ded.off,
        sick: ded.sick,
        effectiveLimit,
        minRequired: effectiveLimit,
        scheduled,
        delta,
        status,
        label,
      });
    }
  }

  // Catch any non-casual role scheduled in shifts that has no quota in divisionQuotas
  for (const rt of schedMetrics.roleTotals) {
    if (rt.isCasual) continue;
    const key = `${rt.role.trim().toLowerCase()}__staff`;
    if (!matchedRoleKeys.has(key) && rt.count > 0) {
      items.push({
        division: rt.role,
        isCasual: false,
        quotaRaw: 0,
        off: 0,
        sick: 0,
        effectiveLimit: 0,
        minRequired: 0,
        scheduled: rt.count,
        delta: rt.count,
        status: 'exceeded',
        label: `MP Habis (+${rt.count}, kuota 0)`,
      });
    }
  }

  const exceededDivisions = items
    .filter((i) => i.status === 'exceeded')
    .map((i) => i.division);
  const unfulfilledDivisions = items
    .filter((i) => i.status === 'unfulfilled')
    .map((i) => i.division);

  // Also flag global staff overflow if global OFF/SICK reduces effectiveStaffTarget below scheduled staff
  if (
    !hasPerDivDeductions &&
    schedMetrics.staffInCharge > quotaMetrics.effectiveStaffTarget
  ) {
    exceededDivisions.push(
      `Total Staff (${schedMetrics.staffInCharge}/${quotaMetrics.effectiveStaffTarget})`
    );
  }

  const casualBelowMin = schedMetrics.casualCount < MIN_CASUAL_COUNT;
  if (casualBelowMin && !unfulfilledDivisions.some((d) => /casual/i.test(d))) {
    unfulfilledDivisions.push('Casual (Min. 1)');
  }

  const hasExceeded = exceededDivisions.length > 0;
  const hasUnfulfilled =
    unfulfilledDivisions.length > 0 ||
    schedMetrics.totalMp < quotaMetrics.minOutletMp ||
    casualBelowMin;

  const overallStatus: DivisionFulfillmentStatus = hasExceeded
    ? 'exceeded'
    : hasUnfulfilled
      ? 'unfulfilled'
      : 'fulfilled';

  return {
    items,
    hasExceeded,
    hasUnfulfilled,
    casualBelowMin,
    exceededDivisions,
    unfulfilledDivisions,
    overallStatus,
  };
}

export function getShiftTotal(shift: ShiftWave): number {
  return shift.roles.reduce(
    (sum, r) => sum + Math.max(0, Number(r.count) || 0),
    0
  );
}

export function formatAssignedNames(names: string[]): string {
  const filled = names.map((n) => n.trim()).filter(Boolean);
  return filled.join(', ');
}

export function formatDeductionValue(count: number, noteText: string): string {
  const cleanNote = (noteText || '').trim();
  const hasNote = cleanNote.length > 0 && cleanNote !== '-';
  if (count > 0 && hasNote) return `${count} (${cleanNote})`;
  if (count > 0) return `${count}`;
  if (hasNote) return cleanNote;
  return '-';
}

export function generateWhatsAppText(
  data: ScheduleData,
  options: WaFormatOptions
): string {
  const metrics = computeScheduleMetrics(data);
  const offDisplay = formatDeductionValue(metrics.offCount, data.staffDayOff);
  const sickDisplay = formatDeductionValue(metrics.sickCount, data.staffSick);
  const lines: string[] = [];

  if (options.style === 'compact') {
    lines.push(`*WORKING SCHEDULE — ${data.outlet}*`);
    lines.push(`${data.dateLabel}`);
    lines.push(
      `In Charge: *${metrics.staffInCharge}* | Off: ${offDisplay} | Sick: ${sickDisplay} | Casual: *${metrics.casualCount}* | Total MP: *${metrics.totalMp}*`
    );
    lines.push('');

    if (data.shifts.length === 0) {
      lines.push('_Belum ada jadwal shift diatur_');
    } else {
      for (const shift of data.shifts) {
        const total = getShiftTotal(shift);
        const timeLabel =
          options.includeEndTime && shift.endTime
            ? `${shift.startTime}–${shift.endTime}`
            : shift.startTime;
        const summaryParts = shift.roles
          .filter((r) => r.count > 0)
          .map((r) => {
            const namesText =
              options.includeStaffNames && formatAssignedNames(r.staffNames)
                ? ` (${formatAssignedNames(r.staffNames)})`
                : '';
            return `${r.count} ${r.role}${namesText}`;
          });
        lines.push(`*${timeLabel} (${total} Org)*: ${summaryParts.join(', ')}`);
      }
    }

    if (data.notes.trim()) {
      lines.push('');
      lines.push(`Catatan: ${data.notes.trim()}`);
    }

    return lines.join('\n');
  }

  lines.push('*WORKING SCHEDULE*');
  lines.push(data.dateLabel || '-');
  lines.push(`*STAFF IN CHARGE* : ${metrics.staffInCharge}`);
  lines.push(`*STAFF DAY OFF* : ${offDisplay}`);
  lines.push(`*STAFF SICK* : ${sickDisplay}`);
  lines.push(`*CASUAL* : ${metrics.casualCount}`);
  lines.push(`*TOTAL MP* : ${metrics.totalMp}`);
  lines.push('');
  lines.push(`*${data.outlet || 'OUTLET'}*`);

  if (data.shifts.length === 0) {
    lines.push('_Belum ada jadwal shift untuk tanggal ini_');
  }

  data.shifts.forEach((shift, idx) => {
    const shiftTotal = getShiftTotal(shift);
    const timeHeading =
      options.includeEndTime && shift.endTime
        ? `${shift.startTime} - ${shift.endTime}`
        : shift.startTime;

    const orangLabel =
      idx === 0 && options.style === 'standard' ? 'Orang' : 'orang';
    const shiftTag =
      options.style === 'detailed' && shift.label ? ` (${shift.label})` : '';

    lines.push(`*${timeHeading} : ${shiftTotal} ${orangLabel}*${shiftTag}`);

    for (const roleItem of shift.roles) {
      if (roleItem.count <= 0) continue;
      const filledNames = options.includeStaffNames
        ? formatAssignedNames(roleItem.staffNames)
        : '';
      const nameSuffix = filledNames ? ` (${filledNames})` : '';
      const noteSuffix =
        options.style === 'detailed' && roleItem.notes?.trim()
          ? ` — ${roleItem.notes.trim()}`
          : '';

      if (roleItem.isCasual) {
        lines.push(
          `- *${roleItem.count} ${roleItem.role}*${nameSuffix}${noteSuffix}`
        );
      } else {
        lines.push(
          `- ${roleItem.count} ${roleItem.role}${nameSuffix}${noteSuffix}`
        );
      }
    }

    if (idx < data.shifts.length - 1) {
      lines.push('');
    }
  });

  if (options.includeRoleSummary && metrics.roleTotals.length > 0) {
    lines.push('');
    lines.push('*REKAP DIVISI*');
    for (const rt of metrics.roleTotals) {
      lines.push(`- ${rt.role}: ${rt.count} Orang`);
    }
  }

  if (data.notes.trim()) {
    lines.push('');
    lines.push(`*CATATAN* : ${data.notes.trim()}`);
  }

  return lines.join('\n');
}

export function generateMultiOutletWhatsAppText(
  dateKey: string,
  outletConfigs: Record<OutletId, OutletConfig>,
  schedulesMap: Record<string, ScheduleData>,
  options: WaFormatOptions
): string {
  const dateLabel = formatDateKeyToLabel(dateKey);

  const orderedOutlets = getOrderedOutlets(outletConfigs);

  const outletEntries = orderedOutlets.map((config) => {
    const id = makeScheduleId(dateKey, config.outletId);
    const existing = schedulesMap[id];
    const schedule = existing || createBlankSchedule(dateKey, config);
    const metrics = computeScheduleMetrics(schedule);
    return { config, schedule, metrics };
  });

  const activeEntries = options.includeUnscheduledOutlets
    ? outletEntries
    : outletEntries.filter((e) => e.metrics.totalMp > 0);

  let grandStaff = 0;
  let grandOff = 0;
  let grandSick = 0;
  let grandCasual = 0;
  let grandTotal = 0;
  let scheduledCount = 0;

  for (const entry of outletEntries) {
    if (entry.metrics.totalMp > 0) scheduledCount += 1;
    grandStaff += entry.metrics.staffInCharge;
    grandOff += entry.metrics.offCount;
    grandSick += entry.metrics.sickCount;
    grandCasual += entry.metrics.casualCount;
    grandTotal += entry.metrics.totalMp;
  }

  const lines: string[] = [];
  lines.push('*WORKING SCHEDULE ALL OUTLET*');
  lines.push(dateLabel);
  lines.push(`*OUTLET TERJADWAL* : ${scheduledCount} / ${orderedOutlets.length} Outlet`);
  lines.push(`*TOTAL STAFF IN CHARGE* : ${grandStaff}`);
  lines.push(`*TOTAL STAFF OFF* : ${grandOff}`);
  lines.push(`*TOTAL STAFF SICK* : ${grandSick}`);
  lines.push(`*TOTAL CASUAL* : ${grandCasual}`);
  lines.push(`*GRAND TOTAL MP* : ${grandTotal}`);

  if (activeEntries.length === 0) {
    lines.push('');
    lines.push('_Belum ada jadwal outlet yang diisi untuk tanggal ini._');
    return lines.join('\n');
  }

  for (const entry of activeEntries) {
    const { schedule, metrics, config } = entry;
    const offDisplay = formatDeductionValue(metrics.offCount, schedule.staffDayOff);
    const sickDisplay = formatDeductionValue(metrics.sickCount, schedule.staffSick);

    lines.push('');
    lines.push('────────────────────');
    lines.push(`*${config.outletName}*`);
    lines.push(
      `Staff: ${metrics.staffInCharge} | Off: ${offDisplay} | Sick: ${sickDisplay} | *Casual: ${metrics.casualCount}* | *Total MP: ${metrics.totalMp}*`
    );

    if (schedule.shifts.length === 0) {
      lines.push('_Belum ada shift diatur_');
      continue;
    }

    if (options.style === 'compact') {
      for (const shift of schedule.shifts) {
        const shiftTotal = getShiftTotal(shift);
        const timeLabel =
          options.includeEndTime && shift.endTime
            ? `${shift.startTime}–${shift.endTime}`
            : shift.startTime;
        const parts = shift.roles
          .filter((r) => r.count > 0)
          .map((r) => {
            const names =
              options.includeStaffNames && formatAssignedNames(r.staffNames)
                ? ` (${formatAssignedNames(r.staffNames)})`
                : '';
            return `${r.count} ${r.role}${names}`;
          });
        lines.push(`• *${timeLabel} (${shiftTotal} Org)*: ${parts.join(', ')}`);
      }
    } else {
      schedule.shifts.forEach((shift, idx) => {
        const shiftTotal = getShiftTotal(shift);
        const timeHeading =
          options.includeEndTime && shift.endTime
            ? `${shift.startTime} - ${shift.endTime}`
            : shift.startTime;
        const shiftTag =
          options.style === 'detailed' && shift.label
            ? ` (${shift.label})`
            : '';
        lines.push(`*${timeHeading} : ${shiftTotal} Orang*${shiftTag}`);

        for (const roleItem of shift.roles) {
          if (roleItem.count <= 0) continue;
          const names = options.includeStaffNames
            ? formatAssignedNames(roleItem.staffNames)
            : '';
          const nameSuffix = names ? ` (${names})` : '';
          if (roleItem.isCasual) {
            lines.push(`- *${roleItem.count} ${roleItem.role}*${nameSuffix}`);
          } else {
            lines.push(`- ${roleItem.count} ${roleItem.role}${nameSuffix}`);
          }
        }
        if (idx < schedule.shifts.length - 1) {
          lines.push('');
        }
      });
    }

    if (options.includeRoleSummary && metrics.roleTotals.length > 0) {
      const summaryLine = metrics.roleTotals
        .map((rt) => `${rt.role}: ${rt.count}`)
        .join(' · ');
      lines.push(`Rekap Divisi: ${summaryLine}`);
    }

    if (schedule.notes.trim()) {
      lines.push(`Catatan: ${schedule.notes.trim()}`);
    }
  }

  return lines.join('\n');
}

export function hasScheduleContent(schedule: ScheduleData): boolean {
  return (
    schedule.shifts.length > 0 ||
    schedule.offCount > 0 ||
    schedule.sickCount > 0 ||
    schedule.notes.trim().length > 0 ||
    (schedule.staffDayOff.trim().length > 0 && schedule.staffDayOff.trim() !== '-') ||
    (schedule.staffSick.trim().length > 0 && schedule.staffSick.trim() !== '-')
  );
}

export function getOutletSchedulesAcrossDates(
  outletId: OutletId,
  schedulesMap: Record<string, ScheduleData>
): ScheduleData[] {
  return Object.values(schedulesMap)
    .filter((s) => s && s.outletId === outletId && hasScheduleContent(s))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

export function generateOutletAllDatesWhatsAppText(
  outletConfig: OutletConfig,
  schedulesMap: Record<string, ScheduleData>,
  options: WaFormatOptions
): string {
  const allForOutlet = getOutletSchedulesAcrossDates(
    outletConfig.outletId,
    schedulesMap
  );
  const excludedSet = new Set(options.excludedDateKeys || []);
  const included = allForOutlet.filter((s) => !excludedSet.has(s.dateKey));

  const lines: string[] = [];
  lines.push(`*WORKING SCHEDULE — ${outletConfig.outletName}*`);

  if (included.length === 0) {
    lines.push('');
    lines.push(
      allForOutlet.length === 0
        ? '_Belum ada jadwal atau draf working schedule untuk outlet ini._'
        : '_Tidak ada tanggal yang dicentang untuk ditampilkan._'
    );
    return lines.join('\n');
  }

  const firstLabel =
    included[0].dateLabel || formatDateKeyToLabel(included[0].dateKey);
  const lastLabel =
    included[included.length - 1].dateLabel ||
    formatDateKeyToLabel(included[included.length - 1].dateKey);

  lines.push(
    included.length === 1
      ? `*TANGGAL* : ${firstLabel}`
      : `*RENTANG* : ${included.length} Tanggal (${firstLabel} — ${lastLabel})`
  );

  included.forEach((schedule, dateIdx) => {
    const metrics = computeScheduleMetrics(schedule);
    const offDisplay = formatDeductionValue(metrics.offCount, schedule.staffDayOff);
    const sickDisplay = formatDeductionValue(metrics.sickCount, schedule.staffSick);
    const dateHeader =
      schedule.dateLabel || formatDateKeyToLabel(schedule.dateKey);

    lines.push('');
    lines.push('────────────────────');
    lines.push(`*${dateIdx + 1}. ${dateHeader}*`);

    if (options.style === 'compact') {
      lines.push(
        `In Charge: *${metrics.staffInCharge}* | Off: ${offDisplay} | Sick: ${sickDisplay} | Casual: *${metrics.casualCount}* | Total MP: *${metrics.totalMp}*`
      );
      if (schedule.shifts.length === 0) {
        lines.push('_Belum ada shift diatur_');
      } else {
        for (const shift of schedule.shifts) {
          const shiftTotal = getShiftTotal(shift);
          const timeLabel =
            options.includeEndTime && shift.endTime
              ? `${shift.startTime}–${shift.endTime}`
              : shift.startTime;
          const parts = shift.roles
            .filter((r) => r.count > 0)
            .map((r) => {
              const names =
                options.includeStaffNames && formatAssignedNames(r.staffNames)
                  ? ` (${formatAssignedNames(r.staffNames)})`
                  : '';
              return `${r.count} ${r.role}${names}`;
            });
          lines.push(`• *${timeLabel} (${shiftTotal} Org)*: ${parts.join(', ')}`);
        }
      }
    } else {
      lines.push(`*STAFF IN CHARGE* : ${metrics.staffInCharge}`);
      lines.push(`*STAFF DAY OFF* : ${offDisplay}`);
      lines.push(`*STAFF SICK* : ${sickDisplay}`);
      lines.push(`*CASUAL* : ${metrics.casualCount}`);
      lines.push(`*TOTAL MP* : ${metrics.totalMp}`);
      lines.push('');

      if (schedule.shifts.length === 0) {
        lines.push('_Belum ada jadwal shift untuk tanggal ini_');
      } else {
        schedule.shifts.forEach((shift, sIdx) => {
          const shiftTotal = getShiftTotal(shift);
          const timeHeading =
            options.includeEndTime && shift.endTime
              ? `${shift.startTime} - ${shift.endTime}`
              : shift.startTime;
          const orangLabel =
            sIdx === 0 && options.style === 'standard' ? 'Orang' : 'orang';
          const shiftTag =
            options.style === 'detailed' && shift.label
              ? ` (${shift.label})`
              : '';
          lines.push(`*${timeHeading} : ${shiftTotal} ${orangLabel}*${shiftTag}`);

          for (const roleItem of shift.roles) {
            if (roleItem.count <= 0) continue;
            const filledNames = options.includeStaffNames
              ? formatAssignedNames(roleItem.staffNames)
              : '';
            const nameSuffix = filledNames ? ` (${filledNames})` : '';
            const noteSuffix =
              options.style === 'detailed' && roleItem.notes?.trim()
                ? ` — ${roleItem.notes.trim()}`
                : '';
            if (roleItem.isCasual) {
              lines.push(
                `- *${roleItem.count} ${roleItem.role}*${nameSuffix}${noteSuffix}`
              );
            } else {
              lines.push(
                `- ${roleItem.count} ${roleItem.role}${nameSuffix}${noteSuffix}`
              );
            }
          }

          if (sIdx < schedule.shifts.length - 1) {
            lines.push('');
          }
        });
      }
    }

    if (options.includeRoleSummary && metrics.roleTotals.length > 0) {
      lines.push('');
      lines.push(
        `Rekap Divisi: ${metrics.roleTotals
          .map((rt) => `${rt.role}: ${rt.count}`)
          .join(' · ')}`
      );
    }

    if (schedule.notes.trim()) {
      lines.push(`Catatan: ${schedule.notes.trim()}`);
    }
  });

  return lines.join('\n');
}

export function generateExcelTSV(data: ScheduleData): string {
  const metrics = computeScheduleMetrics(data);
  const offDisplay = formatDeductionValue(metrics.offCount, data.staffDayOff);
  const sickDisplay = formatDeductionValue(metrics.sickCount, data.staffSick);

  const rows: string[][] = [
    ['WORKING SCHEDULE', data.outlet, data.dateLabel],
    ['STAFF IN CHARGE', String(metrics.staffInCharge), 'STAFF DAY OFF', offDisplay, 'STAFF SICK', sickDisplay],
    ['CASUAL', String(metrics.casualCount), 'TOTAL MP', String(metrics.totalMp)],
    [],
    ['Gelombang Shift', 'Jam Masuk', 'Jam Pulang', 'Divisi / Posisi', 'Kategori', 'Jumlah MP', 'Nama Staff', 'Catatan'],
  ];

  for (const shift of data.shifts) {
    for (const role of shift.roles) {
      rows.push([
        shift.label || `Shift ${shift.startTime}`,
        shift.startTime,
        shift.endTime || '-',
        role.role,
        role.isCasual ? 'Casual' : 'Staff In Charge',
        String(role.count),
        formatAssignedNames(role.staffNames) || '-',
        role.notes || '-',
      ]);
    }
  }

  rows.push([]);
  rows.push(['TOTAL', '', '', '', '', String(metrics.totalMp), '', '']);

  return rows.map((row) => row.join('\t')).join('\n');
}

export function generateCSV(data: ScheduleData): string {
  const metrics = computeScheduleMetrics(data);
  const offDisplay = formatDeductionValue(metrics.offCount, data.staffDayOff);
  const sickDisplay = formatDeductionValue(metrics.sickCount, data.staffSick);

  const escapeCell = (val: string) => {
    if (/[",\n]/.test(val)) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  const rows: string[][] = [
    ['Outlet', 'Tanggal / Hari', 'Gelombang Shift', 'Jam Masuk', 'Jam Pulang', 'Divisi / Posisi', 'Kategori', 'Jumlah MP', 'Nama Staff', 'Catatan'],
  ];

  for (const shift of data.shifts) {
    for (const role of shift.roles) {
      rows.push([
        data.outlet,
        data.dateLabel,
        shift.label || `Shift ${shift.startTime}`,
        shift.startTime,
        shift.endTime || '-',
        role.role,
        role.isCasual ? 'Casual' : 'Staff In Charge',
        String(role.count),
        formatAssignedNames(role.staffNames) || '-',
        role.notes || '-',
      ]);
    }
  }

  rows.push([
    data.outlet,
    data.dateLabel,
    'TOTAL',
    '',
    '',
    `Staff: ${metrics.staffInCharge} | Casual: ${metrics.casualCount} | Off: ${offDisplay} | Sick: ${sickDisplay}`,
    'All',
    String(metrics.totalMp),
    '',
    data.notes || '',
  ]);

  return rows.map((r) => r.map(escapeCell).join(',')).join('\n');
}

export function parseWhatsAppSchedule(
  rawText: string,
  fallbackDateKey: string = DEFAULT_DATE_KEY,
  fallbackOutletId: OutletId = 'sh-the-barn',
  outletConfigs: Record<OutletId, OutletConfig> = DEFAULT_OUTLET_CONFIGS
): ScheduleData | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return null;

  let outlet = '';
  let dateLabel = '';
  let offCount = 0;
  let sickCount = 0;
  let staffDayOff = '-';
  let staffSick = '-';
  let notes = '';
  const shifts: ShiftWave[] = [];
  let currentShift: ShiftWave | null = null;

  const stripStars = (s: string) => s.replace(/\*/g, '').trim();

  const parseCountAndName = (val: string): { count: number; label: string } => {
    const trimmed = val.trim();
    if (!trimmed || trimmed === '-') return { count: 0, label: '-' };
    const match = trimmed.match(/^(\d+)\s*(?:\(([^)]+)\))?$/);
    if (match) {
      return {
        count: parseInt(match[1], 10) || 0,
        label: match[2] ? match[2].trim() : '-',
      };
    }
    return { count: 0, label: trimmed };
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const clean = stripStars(raw);

    if (/^working\s*schedule$/i.test(clean)) {
      continue;
    }

    const dayOffMatch = clean.match(/^staff\s*(?:day\s*)?off\s*:\s*(.*)$/i);
    if (dayOffMatch) {
      const parsed = parseCountAndName(dayOffMatch[1]);
      offCount = parsed.count;
      staffDayOff = parsed.label;
      continue;
    }

    const sickMatch = clean.match(/^staff\s*sick\s*:\s*(.*)$/i);
    if (sickMatch) {
      const parsed = parseCountAndName(sickMatch[1]);
      sickCount = parsed.count;
      staffSick = parsed.label;
      continue;
    }

    if (/^(staff\s*in\s*charge|casual|total\s*mp)\s*:/i.test(clean)) {
      continue;
    }

    const noteMatch = clean.match(/^(catatan|notes?)\s*:\s*(.*)$/i);
    if (noteMatch) {
      notes = noteMatch[2].trim();
      continue;
    }

    const shiftMatch = clean.match(
      /^(\d{1,2}[.:]\d{2})(?:\s*[-–]\s*(\d{1,2}[.:]\d{2}))?\s*:\s*\d+\s*orang/i
    );
    if (shiftMatch) {
      const startTime = shiftMatch[1].replace(':', '.');
      const endTime = shiftMatch[2]
        ? shiftMatch[2].replace(':', '.')
        : inferEndTime(startTime);
      currentShift = {
        id: `shift-${Date.now()}-${shifts.length}`,
        startTime,
        endTime,
        label: inferShiftLabel(startTime, shifts.length),
        roles: [],
      };
      shifts.push(currentShift);
      continue;
    }

    const roleMatch = raw.match(/^[-•]\s*(.+)$/);
    if (roleMatch && currentShift) {
      const innerRaw = roleMatch[1].trim();
      const hasStar = innerRaw.includes('*');
      const innerClean = stripStars(innerRaw);

      let namesPart = '';
      let roleAndCount = innerClean;
      const parenMatch = innerClean.match(/^(.+?)\s*\(([^)]+)\)$/);
      if (parenMatch) {
        roleAndCount = parenMatch[1].trim();
        namesPart = parenMatch[2].trim();
      }

      const countRoleMatch = roleAndCount.match(/^(\d+)\s+(.+)$/);
      const count = countRoleMatch
        ? Math.max(1, parseInt(countRoleMatch[1], 10))
        : 1;
      const roleName = countRoleMatch ? countRoleMatch[2].trim() : roleAndCount;
      const isCasual = hasStar || /casual/i.test(roleName);

      const parsedNames = namesPart
        ? namesPart.split(',').map((s) => s.trim())
        : [];
      const staffNames = Array.from(
        { length: count },
        (_, idx) => parsedNames[idx] || ''
      );

      const roleObj: RoleAllocation = {
        id: `role-${Date.now()}-${shifts.length}-${currentShift.roles.length}`,
        role: roleName,
        count,
        isCasual,
        staffNames,
        notes: '',
      };
      currentShift.roles.push(roleObj);
      continue;
    }

    if (
      !dateLabel &&
      /\d{4}|\/|senin|selasa|rabu|kamis|jumat|sabtu|minggu|jan|feb|mar|apr|mei|jun|jul|agu|sep|okt|nov|des/i.test(
        clean
      )
    ) {
      dateLabel = clean;
      continue;
    }

    if (
      shifts.length === 0 &&
      raw.startsWith('*') &&
      raw.endsWith('*') &&
      !clean.includes(':')
    ) {
      outlet = clean;
      continue;
    }
  }

  if (shifts.length === 0) return null;

  const allConfiguredOutlets = getOrderedOutlets(outletConfigs);
  const matchedOutlet = allConfiguredOutlets.find(
    (o) =>
      outlet.toUpperCase().includes(o.outletName.toUpperCase()) ||
      outlet.toUpperCase().includes(o.outletName.toUpperCase().replace('JUSTUS ', ''))
  );
  const resolvedOutletId = matchedOutlet ? matchedOutlet.outletId : fallbackOutletId;
  const fallbackConfig =
    outletConfigs[fallbackOutletId] || DEFAULT_OUTLET_CONFIGS['sh-the-barn'];
  const resolvedOutletName =
    outlet.toUpperCase() === 'JUSTUS SH FCL'
      ? 'SH THE BARN'
      : outlet ||
        (matchedOutlet
          ? matchedOutlet.outletName
          : fallbackConfig.outletName);

  return {
    dateKey: fallbackDateKey,
    outletId: resolvedOutletId,
    outlet: resolvedOutletName,
    dateLabel: dateLabel || formatDateKeyToLabel(fallbackDateKey),
    offCount,
    sickCount,
    staffDayOff,
    staffSick,
    divisionDeductions: [],
    notes,
    shifts,
  };
}

function inferEndTime(startTime: string): string {
  const hour = parseInt(startTime.split('.')[0], 10);
  if (Number.isNaN(hour)) return '';
  const endHour = (hour + 8) % 24;
  return `${endHour}.00`;
}

function inferShiftLabel(startTime: string, index: number): string {
  const hour = parseInt(startTime.split('.')[0], 10);
  if (hour <= 10) return 'Opening';
  if (hour <= 11) return 'Mid Shift';
  if (hour >= 12) return 'Peak & Closing';
  return `Gelombang ${index + 1}`;
}

export function timeToDecimalHours(timeStr: string): number {
  const cleaned = timeStr.replace(':', '.').trim();
  const [hStr, mStr] = cleaned.split('.');
  const h = parseInt(hStr || '0', 10);
  const m = parseInt(mStr || '0', 10);
  if (Number.isNaN(h)) return 9;
  return h + (Number.isNaN(m) ? 0 : m / 60);
}
