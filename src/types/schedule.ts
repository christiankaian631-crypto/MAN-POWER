export type OutletId = string;

export interface OutletDefinition {
  id: OutletId;
  name: string;
  shortCode: string;
}

export interface DivisionQuota {
  id: string;
  division: string;
  targetCount: number;
  isCasual: boolean;
}

export interface DivisionDeduction {
  division: string;
  off: number;
  sick: number;
}

export interface OutletConfig {
  outletId: OutletId;
  outletName: string;
  minOutletMp: number;
  divisionQuotas: DivisionQuota[];
}

export interface RoleAllocation {
  id: string;
  role: string;
  count: number;
  isCasual: boolean;
  staffNames: string[];
  notes?: string;
}

export interface ShiftWave {
  id: string;
  startTime: string;
  endTime: string;
  label: string;
  roles: RoleAllocation[];
}

export interface ScheduleData {
  dateKey: string;
  outletId: OutletId;
  outlet: string;
  dateLabel: string;
  offCount: number;
  sickCount: number;
  staffDayOff: string;
  staffSick: string;
  divisionDeductions: DivisionDeduction[];
  notes: string;
  shifts: ShiftWave[];
}

export type WaTemplateStyle = 'standard' | 'detailed' | 'compact';
export type WaReportScope = 'single' | 'outlet-all-dates' | 'all';

export interface WaFormatOptions {
  scope: WaReportScope;
  style: WaTemplateStyle;
  includeStaffNames: boolean;
  includeEndTime: boolean;
  includeRoleSummary: boolean;
  includeUnscheduledOutlets: boolean;
  excludedDateKeys?: string[];
}

export type ActiveWorkspaceTab =
  | 'overview'
  | 'divisions'
  | 'whatsapp'
  | 'timeline'
  | 'import';
