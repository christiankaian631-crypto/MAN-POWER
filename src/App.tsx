/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Component, ErrorInfo, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { DivisionManpowerPanel } from './components/DivisionManpowerPanel';
import { ImportWaTextView } from './components/ImportWaTextView';
import { OutletDateBar } from './components/OutletDateBar';
import { ScheduleTableView } from './components/ScheduleTableView';
import { ShiftTimelineView } from './components/ShiftTimelineView';
import { SummaryStrip } from './components/SummaryStrip';
import { TopBar } from './components/TopBar';
import { WhatsAppTemplatePanel } from './components/WhatsAppTemplatePanel';
import {
  auth,
  deleteOutletConfigFromFirestore,
  fetchUserOutletConfigs,
  fetchUserSchedules,
  saveDailyScheduleToFirestore,
  saveOutletConfigToFirestore,
  signInWithGoogle,
  signOutGoogle,
  testFirestoreConnection,
} from './lib/firebase';
import {
  ActiveWorkspaceTab,
  OutletConfig,
  OutletId,
  ScheduleData,
  WaFormatOptions,
} from './types/schedule';
import {
  DEFAULT_DATE_KEY,
  DEFAULT_MIN_OUTLET_MP,
  DEFAULT_OUTLET_CONFIGS,
  DEFAULT_SCHEDULE,
  MIN_CASUAL_COUNT,
  VALID_OUTLET_ID_REGEX,
  computeOutletQuotaMetrics,
  computeScheduleMetrics,
  createBlankSchedule,
  createDefaultOutletConfig,
  createOutletIdFromName,
  createScheduleFromOutletConfig,
  generateMultiOutletWhatsAppText,
  generateWhatsAppText,
  isDefaultOutletId,
  makeScheduleId,
} from './utils/scheduleDefaults';

const STORAGE_SCHEDULES_KEY = 'justus_shiftdesk_schedules_v3';
const STORAGE_OUTLET_CONFIGS_KEY = 'justus_shiftdesk_outlet_configs_v3';

function sanitizeOutletConfig(
  outletId: string,
  rawConfig: Partial<OutletConfig>
): OutletConfig {
  const base = DEFAULT_OUTLET_CONFIGS[outletId];
  const rawQuotas = rawConfig.divisionQuotas;
  return {
    outletId,
    outletName:
      String(rawConfig.outletName || base?.outletName || 'OUTLET').trim().slice(0, 80) ||
      'OUTLET',
    minOutletMp:
      typeof rawConfig.minOutletMp === 'number'
        ? rawConfig.minOutletMp
        : (base?.minOutletMp ?? DEFAULT_MIN_OUTLET_MP),
    divisionQuotas: Array.isArray(rawQuotas)
      ? rawQuotas.map((d) => ({
          ...d,
          targetCount: d.isCasual
            ? Math.max(MIN_CASUAL_COUNT, Number(d.targetCount) || 0)
            : Math.max(0, Number(d.targetCount) || 0),
        }))
      : base?.divisionQuotas || createDefaultOutletConfig(outletId, 'OUTLET').divisionQuotas,
  };
}

function loadInitialOutletConfigs(): Record<OutletId, OutletConfig> {
  try {
    const raw = localStorage.getItem(STORAGE_OUTLET_CONFIGS_KEY);
    if (!raw) return DEFAULT_OUTLET_CONFIGS;
    const parsed = JSON.parse(raw) as Partial<Record<OutletId, OutletConfig>>;
    const merged: Record<OutletId, OutletConfig> = { ...DEFAULT_OUTLET_CONFIGS };
    for (const [key, value] of Object.entries(parsed)) {
      if (
        !value ||
        !key ||
        key === 'sh-fcl' ||
        key.length > 64 ||
        !VALID_OUTLET_ID_REGEX.test(key)
      ) {
        continue;
      }
      merged[key] = sanitizeOutletConfig(key, value);
    }
    return merged;
  } catch {
    return DEFAULT_OUTLET_CONFIGS;
  }
}

function normalizeSchedule(s: ScheduleData): ScheduleData {
  const rawOutletId = String(s.outletId || '');
  const resolvedOutletId: OutletId =
    rawOutletId === 'sh-fcl' ||
    !rawOutletId ||
    rawOutletId.length > 64 ||
    !VALID_OUTLET_ID_REGEX.test(rawOutletId)
      ? 'sh-the-barn'
      : rawOutletId;
  const resolvedOutletName =
    s.outlet?.toUpperCase() === 'JUSTUS SH FCL' ? 'SH THE BARN' : s.outlet;

  return {
    ...s,
    outletId: resolvedOutletId,
    outlet: resolvedOutletName,
    offCount: Number(s.offCount) || 0,
    sickCount: Number(s.sickCount) || 0,
    staffDayOff: s.staffDayOff || '-',
    staffSick: s.staffSick || '-',
    divisionDeductions: Array.isArray(s.divisionDeductions)
      ? s.divisionDeductions
      : [],
  };
}

function loadInitialSchedules(): Record<string, ScheduleData> {
  const defaultId = makeScheduleId(DEFAULT_DATE_KEY, 'sh-the-barn');
  try {
    const raw = localStorage.getItem(STORAGE_SCHEDULES_KEY);
    if (!raw) {
      return { [defaultId]: DEFAULT_SCHEDULE };
    }
    const parsed = JSON.parse(raw) as Record<string, ScheduleData>;
    if (parsed && typeof parsed === 'object') {
      const normalized: Record<string, ScheduleData> = {
        [defaultId]: DEFAULT_SCHEDULE,
      };
      for (const [k, v] of Object.entries(parsed)) {
        if (v && Array.isArray(v.shifts)) {
          const norm = normalizeSchedule(v);
          const cleanKey = makeScheduleId(norm.dateKey, norm.outletId);
          normalized[cleanKey] = norm;
        }
      }
      return normalized;
    }
  } catch {
    // Fallback
  }
  return { [defaultId]: DEFAULT_SCHEDULE };
}

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Workspace ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
          <div className="max-w-md w-full border border-slate-200 bg-white rounded-lg p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Terjadi Gangguan Sinkronisasi
            </h2>
            <p className="text-xs text-slate-600 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="rounded-md bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
            >
              Muat Ulang Tampilan
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ShiftDeskWorkspace() {
  const [selectedDateKey, setSelectedDateKey] = useState<string>(DEFAULT_DATE_KEY);
  const [selectedOutletId, setSelectedOutletId] =
    useState<OutletId>('sh-the-barn');
  const [outletConfigs, setOutletConfigs] = useState<
    Record<OutletId, OutletConfig>
  >(loadInitialOutletConfigs);
  const [schedulesMap, setSchedulesMap] = useState<Record<string, ScheduleData>>(
    loadInitialSchedules
  );
  const [activeTab, setActiveTab] = useState<ActiveWorkspaceTab>('overview');
  const [headerCopied, setHeaderCopied] = useState(false);
  const [waOptions, setWaOptions] = useState<WaFormatOptions>({
    scope: 'single',
    style: 'standard',
    includeStaffNames: true,
    includeEndTime: false,
    includeRoleSummary: false,
    includeUnscheduledOutlets: false,
  });

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncState, setSyncState] = useState<
    'local' | 'saving' | 'saved' | 'error'
  >('local');

  const scheduleSaveTimerRef = useRef<number | null>(null);
  const configSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    void testFirestoreConnection();

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        setSyncState('saving');
        try {
          const [cloudConfigs, cloudSchedules] = await Promise.all([
            fetchUserOutletConfigs(nextUser.uid),
            fetchUserSchedules(nextUser.uid),
          ]);

          setOutletConfigs((prev) => ({ ...prev, ...cloudConfigs }));
          setSchedulesMap((prev) => ({ ...prev, ...cloudSchedules }));
          setSyncState('saved');
        } catch {
          setSyncState('error');
        }
      } else {
        setSyncState('local');
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_OUTLET_CONFIGS_KEY,
        JSON.stringify(outletConfigs)
      );
    } catch {
      // Ignore quota errors
    }
  }, [outletConfigs]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_SCHEDULES_KEY,
        JSON.stringify(schedulesMap)
      );
    } catch {
      // Ignore quota errors
    }
  }, [schedulesMap]);

  const scheduleId = makeScheduleId(selectedDateKey, selectedOutletId);
  const activeOutletConfig =
    outletConfigs[selectedOutletId] || DEFAULT_OUTLET_CONFIGS['sh-the-barn'];
  const currentSchedule: ScheduleData =
    schedulesMap[scheduleId] ||
    createBlankSchedule(selectedDateKey, activeOutletConfig);

  const persistScheduleToCloud = useCallback(
    (nextSchedule: ScheduleData) => {
      if (!user) return;
      if (scheduleSaveTimerRef.current) {
        window.clearTimeout(scheduleSaveTimerRef.current);
      }
      setSyncState('saving');
      scheduleSaveTimerRef.current = window.setTimeout(async () => {
        try {
          await saveDailyScheduleToFirestore(user.uid, nextSchedule);
          setSyncState('saved');
        } catch {
          setSyncState('error');
        }
      }, 900);
    },
    [user]
  );

  const persistOutletConfigToCloud = useCallback(
    (nextConfig: OutletConfig) => {
      if (!user) return;
      if (configSaveTimerRef.current) {
        window.clearTimeout(configSaveTimerRef.current);
      }
      setSyncState('saving');
      configSaveTimerRef.current = window.setTimeout(async () => {
        try {
          await saveOutletConfigToFirestore(user.uid, nextConfig);
          setSyncState('saved');
        } catch {
          setSyncState('error');
        }
      }, 900);
    },
    [user]
  );

  const updateCurrentSchedule = (
    updater: (prev: ScheduleData) => ScheduleData
  ) => {
    setSchedulesMap((prev) => {
      const base =
        prev[scheduleId] ||
        createBlankSchedule(selectedDateKey, activeOutletConfig);
      const updated = updater(base);
      persistScheduleToCloud(updated);
      return { ...prev, [scheduleId]: updated };
    });
  };

  const updateOutletConfig = (
    outletId: OutletId,
    updater: (prev: OutletConfig) => OutletConfig
  ) => {
    setOutletConfigs((prev) => {
      const updated = updater(prev[outletId]);
      persistOutletConfigToCloud(updated);
      return { ...prev, [outletId]: updated };
    });
  };

  const handleAddOutlet = (outletName: string, minOutletMp: number) => {
    const newId = createOutletIdFromName(outletName, Object.keys(outletConfigs));
    const newConfig = createDefaultOutletConfig(newId, outletName, minOutletMp);
    setOutletConfigs((prev) => ({
      ...prev,
      [newId]: newConfig,
    }));
    setSelectedOutletId(newId);
    if (user) {
      setSyncState('saving');
      void saveOutletConfigToFirestore(user.uid, newConfig)
        .then(() => setSyncState('saved'))
        .catch(() => setSyncState('error'));
    }
  };

  const handleRemoveCustomOutlet = async (outletId: OutletId) => {
    if (isDefaultOutletId(outletId)) return;
    setOutletConfigs((prev) => {
      const next = { ...prev };
      delete next[outletId];
      return next;
    });
    if (selectedOutletId === outletId) {
      setSelectedOutletId('sh-the-barn');
    }
    if (user) {
      setSyncState('saving');
      try {
        await deleteOutletConfigFromFirestore(user.uid, outletId);
        setSyncState('saved');
      } catch {
        setSyncState('error');
      }
    }
  };

  const handleCopyWhatsAppFromTopBar = async () => {
    const text =
      waOptions.scope === 'all'
        ? generateMultiOutletWhatsAppText(
            selectedDateKey,
            outletConfigs,
            schedulesMap,
            waOptions
          )
        : generateWhatsAppText(currentSchedule, waOptions);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setHeaderCopied(true);
    setTimeout(() => setHeaderCopied(false), 2000);
  };

  const handleApplyQuotaTemplate = () => {
    const generated = createScheduleFromOutletConfig(
      selectedDateKey,
      activeOutletConfig,
      currentSchedule
    );
    updateCurrentSchedule(() => generated);
    setActiveTab('overview');
  };

  const handleAutoAdjustCasualBackup = () => {
    updateCurrentSchedule((prev) => {
      const metrics = computeScheduleMetrics(prev);
      const quota = computeOutletQuotaMetrics(activeOutletConfig, prev);
      const minNeededCasual = Math.max(
        MIN_CASUAL_COUNT,
        quota.minOutletMp - metrics.staffInCharge
      );
      const deficit = Math.max(
        0,
        minNeededCasual - metrics.casualCount,
        quota.minOutletMp - metrics.totalMp
      );
      if (deficit <= 0) return prev;

      if (prev.shifts.length === 0) {
        return createScheduleFromOutletConfig(
          selectedDateKey,
          activeOutletConfig,
          prev
        );
      }

      // Add deficit Casual backup to the last shift wave (or update existing Casual line)
      const nextShifts = [...prev.shifts];
      const targetIdx = nextShifts.length - 1;
      const targetShift = nextShifts[targetIdx];
      const casualRoleIdx = targetShift.roles.findIndex((r) => r.isCasual);

      if (casualRoleIdx >= 0) {
        const existingCasual = targetShift.roles[casualRoleIdx];
        const nextCount = existingCasual.count + deficit;
        const nextNames = Array.from(
          { length: nextCount },
          (_, idx) => existingCasual.staffNames[idx] || ''
        );
        const updatedRoles = [...targetShift.roles];
        updatedRoles[casualRoleIdx] = {
          ...existingCasual,
          count: nextCount,
          staffNames: nextNames,
        };
        nextShifts[targetIdx] = { ...targetShift, roles: updatedRoles };
      } else {
        nextShifts[targetIdx] = {
          ...targetShift,
          roles: [
            ...targetShift.roles,
            {
              id: `role-casual-backup-${Date.now()}`,
              role: 'Casual',
              count: deficit,
              isCasual: true,
              staffNames: Array.from({ length: deficit }, () => ''),
              notes: 'Backup MP',
            },
          ],
        };
      }

      return { ...prev, shifts: nextShifts };
    });
  };

  const handleUpdateField = (
    field: 'outlet' | 'dateLabel' | 'staffDayOff' | 'staffSick' | 'notes',
    value: string
  ) => {
    updateCurrentSchedule((prev) => ({ ...prev, [field]: value }));
  };

  const handleUpdateDeductionCount = (
    type: 'off' | 'sick',
    nextValue: number
  ) => {
    const clamped = Math.max(0, nextValue);
    updateCurrentSchedule((prev) => ({
      ...prev,
      offCount: type === 'off' ? clamped : prev.offCount,
      sickCount: type === 'sick' ? clamped : prev.sickCount,
    }));
  };

  const handleUpdateDivisionDeduction = (
    divisionName: string,
    type: 'off' | 'sick',
    value: number
  ) => {
    const clamped = Math.max(0, value);
    updateCurrentSchedule((prev) => {
      const key = divisionName.trim().toLowerCase();
      const existingList = prev.divisionDeductions || [];
      const idx = existingList.findIndex(
        (d) => d.division.trim().toLowerCase() === key
      );
      const nextList = [...existingList];
      if (idx >= 0) {
        nextList[idx] = {
          ...nextList[idx],
          [type]: clamped,
        };
      } else {
        nextList.push({
          division: divisionName,
          off: type === 'off' ? clamped : 0,
          sick: type === 'sick' ? clamped : 0,
        });
      }
      const sumOff = nextList.reduce((acc, d) => acc + (d.off || 0), 0);
      const sumSick = nextList.reduce((acc, d) => acc + (d.sick || 0), 0);
      return {
        ...prev,
        divisionDeductions: nextList,
        offCount: sumOff,
        sickCount: sumSick,
      };
    });
  };

  const handleUpdateRoleCount = (
    shiftId: string,
    roleId: string,
    delta: number
  ) => {
    updateCurrentSchedule((prev) => ({
      ...prev,
      shifts: prev.shifts.map((shift) => {
        if (shift.id !== shiftId) return shift;
        return {
          ...shift,
          roles: shift.roles.map((r) => {
            if (r.id !== roleId) return r;
            const nextCount = Math.max(0, r.count + delta);
            const nextNames = Array.from(
              { length: nextCount },
              (_, idx) => r.staffNames[idx] || ''
            );
            return { ...r, count: nextCount, staffNames: nextNames };
          }),
        };
      }),
    }));
  };

  const handleUpdateRoleName = (
    shiftId: string,
    roleId: string,
    newRole: string,
    nextIsCasual?: boolean
  ) => {
    updateCurrentSchedule((prev) => ({
      ...prev,
      shifts: prev.shifts.map((shift) => {
        if (shift.id !== shiftId) return shift;
        return {
          ...shift,
          roles: shift.roles.map((r) =>
            r.id === roleId
              ? {
                  ...r,
                  role: newRole,
                  isCasual:
                    typeof nextIsCasual === 'boolean'
                      ? nextIsCasual
                      : r.isCasual,
                }
              : r
          ),
        };
      }),
    }));
  };

  const handleToggleRoleCasual = (shiftId: string, roleId: string) => {
    updateCurrentSchedule((prev) => ({
      ...prev,
      shifts: prev.shifts.map((shift) => {
        if (shift.id !== shiftId) return shift;
        return {
          ...shift,
          roles: shift.roles.map((r) =>
            r.id === roleId ? { ...r, isCasual: !r.isCasual } : r
          ),
        };
      }),
    }));
  };

  const handleUpdateStaffName = (
    shiftId: string,
    roleId: string,
    slotIndex: number,
    name: string
  ) => {
    updateCurrentSchedule((prev) => ({
      ...prev,
      shifts: prev.shifts.map((shift) => {
        if (shift.id !== shiftId) return shift;
        return {
          ...shift,
          roles: shift.roles.map((r) => {
            if (r.id !== roleId) return r;
            const nextNames = Array.from(
              { length: r.count },
              (_, idx) => (idx === slotIndex ? name : r.staffNames[idx] || '')
            );
            return { ...r, staffNames: nextNames };
          }),
        };
      }),
    }));
  };

  const handleAddRole = (shiftId: string) => {
    const defaultDivision =
      activeOutletConfig.divisionQuotas.find((d) => !d.isCasual) ||
      activeOutletConfig.divisionQuotas[0];
    updateCurrentSchedule((prev) => ({
      ...prev,
      shifts: prev.shifts.map((shift) => {
        if (shift.id !== shiftId) return shift;
        return {
          ...shift,
          roles: [
            ...shift.roles,
            {
              id: `role-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              role: defaultDivision ? defaultDivision.division : 'Waiter',
              count: 1,
              isCasual: defaultDivision ? defaultDivision.isCasual : false,
              staffNames: [''],
              notes: '',
            },
          ],
        };
      }),
    }));
  };

  const handleRemoveRole = (shiftId: string, roleId: string) => {
    updateCurrentSchedule((prev) => ({
      ...prev,
      shifts: prev.shifts.map((shift) => {
        if (shift.id !== shiftId) return shift;
        return {
          ...shift,
          roles: shift.roles.filter((r) => r.id !== roleId),
        };
      }),
    }));
  };

  const handleAddShift = () => {
    const defaultDivision =
      activeOutletConfig.divisionQuotas.find((d) => !d.isCasual) ||
      activeOutletConfig.divisionQuotas[0];
    updateCurrentSchedule((prev) => ({
      ...prev,
      shifts: [
        ...prev.shifts,
        {
          id: `shift-${Date.now()}`,
          startTime: prev.shifts.length === 0 ? '9.00' : '14.00',
          endTime: prev.shifts.length === 0 ? '17.00' : '22.00',
          label: prev.shifts.length === 0 ? 'Opening' : 'Afternoon',
          roles: [
            {
              id: `role-${Date.now()}-1`,
              role: defaultDivision ? defaultDivision.division : 'Waiter',
              count: 1,
              isCasual: defaultDivision ? defaultDivision.isCasual : false,
              staffNames: [''],
              notes: '',
            },
          ],
        },
      ],
    }));
  };

  const handleRemoveShift = (shiftId: string) => {
    updateCurrentSchedule((prev) => ({
      ...prev,
      shifts: prev.shifts.filter((s) => s.id !== shiftId),
    }));
  };

  const handleUpdateShiftField = (
    shiftId: string,
    field: 'startTime' | 'endTime' | 'label',
    value: string
  ) => {
    updateCurrentSchedule((prev) => ({
      ...prev,
      shifts: prev.shifts.map((shift) =>
        shift.id === shiftId ? { ...shift, [field]: value } : shift
      ),
    }));
  };

  const handleResetDefault = () => {
    if (
      selectedDateKey === DEFAULT_DATE_KEY &&
      selectedOutletId === 'sh-the-barn'
    ) {
      updateCurrentSchedule(() => DEFAULT_SCHEDULE);
    } else {
      updateCurrentSchedule(() =>
        createScheduleFromOutletConfig(selectedDateKey, activeOutletConfig)
      );
    }
  };

  const handleApplyParsedSchedule = (parsed: ScheduleData) => {
    const targetId = makeScheduleId(parsed.dateKey, parsed.outletId);
    setSchedulesMap((prev) => ({ ...prev, [targetId]: parsed }));
    persistScheduleToCloud(parsed);
    setSelectedDateKey(parsed.dateKey);
    setSelectedOutletId(parsed.outletId);
    setActiveTab('overview');
  };

  // Division Quota Handlers
  const handleUpdateQuotaCount = (
    outletId: OutletId,
    divisionId: string,
    delta: number
  ) => {
    updateOutletConfig(outletId, (cfg) => ({
      ...cfg,
      divisionQuotas: cfg.divisionQuotas.map((d) =>
        d.id === divisionId
          ? {
              ...d,
              targetCount: Math.max(
                d.isCasual ? MIN_CASUAL_COUNT : 0,
                d.targetCount + delta
              ),
            }
          : d
      ),
    }));
  };

  const handleSetQuotaCount = (
    outletId: OutletId,
    divisionId: string,
    value: number
  ) => {
    updateOutletConfig(outletId, (cfg) => ({
      ...cfg,
      divisionQuotas: cfg.divisionQuotas.map((d) =>
        d.id === divisionId
          ? {
              ...d,
              targetCount: Math.max(d.isCasual ? MIN_CASUAL_COUNT : 0, value),
            }
          : d
      ),
    }));
  };

  const handleSetMinOutletMp = (outletId: OutletId, value: number) => {
    updateOutletConfig(outletId, (cfg) => ({
      ...cfg,
      minOutletMp: Math.max(0, value),
    }));
  };

  const handleUpdateDivisionName = (
    outletId: OutletId,
    divisionId: string,
    name: string
  ) => {
    updateOutletConfig(outletId, (cfg) => ({
      ...cfg,
      divisionQuotas: cfg.divisionQuotas.map((d) =>
        d.id === divisionId ? { ...d, division: name } : d
      ),
    }));
  };

  const handleToggleDivisionCasual = (
    outletId: OutletId,
    divisionId: string
  ) => {
    updateOutletConfig(outletId, (cfg) => ({
      ...cfg,
      divisionQuotas: cfg.divisionQuotas.map((d) => {
        if (d.id !== divisionId) return d;
        const nextIsCasual = !d.isCasual;
        return {
          ...d,
          isCasual: nextIsCasual,
          targetCount: nextIsCasual
            ? Math.max(MIN_CASUAL_COUNT, d.targetCount)
            : d.targetCount,
        };
      }),
    }));
  };

  const handleAddDivision = (outletId: OutletId) => {
    updateOutletConfig(outletId, (cfg) => ({
      ...cfg,
      divisionQuotas: [
        ...cfg.divisionQuotas,
        {
          id: `div-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          division: 'Barista',
          targetCount: 1,
          isCasual: false,
        },
      ],
    }));
  };

  const handleRemoveDivision = (outletId: OutletId, divisionId: string) => {
    updateOutletConfig(outletId, (cfg) => ({
      ...cfg,
      divisionQuotas: cfg.divisionQuotas.filter((d) => d.id !== divisionId),
    }));
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google Sign-In failed:', err);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutGoogle();
    } catch (err) {
      console.error('Sign-Out failed:', err);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onCopyWhatsApp={handleCopyWhatsAppFromTopBar}
        copied={headerCopied}
      />

      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 space-y-5">
        {/* Page Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              Working Schedule &amp; Template WA
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              <span>{currentSchedule.outlet}</span>
              <span aria-hidden="true" className="mx-2 text-slate-300">
                /
              </span>
              <span>{currentSchedule.dateLabel}</span>
              <span aria-hidden="true" className="mx-2 text-slate-300">
                ·
              </span>
              <span className="text-slate-500">
                Minimum {activeOutletConfig.minOutletMp} MP outlet termasuk Casual backup
              </span>
            </p>
          </div>
        </div>

        {/* Date Picker, Outlet Switcher & Cloud Sync Bar */}
        <OutletDateBar
          selectedDateKey={selectedDateKey}
          onChangeDateKey={setSelectedDateKey}
          selectedOutletId={selectedOutletId}
          onSelectOutlet={setSelectedOutletId}
          outletConfigs={outletConfigs}
          schedulesMap={schedulesMap}
          onApplyQuotaTemplate={handleApplyQuotaTemplate}
          onAddOutlet={handleAddOutlet}
          user={user}
          authReady={authReady}
          syncState={syncState}
          onSignInGoogle={handleSignIn}
          onSignOutGoogle={handleSignOut}
        />

        {/* 5-Column Manpower Summary Strip */}
        <SummaryStrip
          schedule={currentSchedule}
          outletConfig={activeOutletConfig}
          onUpdateField={handleUpdateField}
          onUpdateDeductionCount={handleUpdateDeductionCount}
          onAutoAdjustCasualBackup={handleAutoAdjustCasualBackup}
        />

        {/* Workspace View Routing */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_410px] gap-6 items-start">
            <ScheduleTableView
              schedule={currentSchedule}
              outletConfig={activeOutletConfig}
              onUpdateRoleCount={handleUpdateRoleCount}
              onUpdateRoleName={handleUpdateRoleName}
              onToggleRoleCasual={handleToggleRoleCasual}
              onUpdateStaffName={handleUpdateStaffName}
              onAddRole={handleAddRole}
              onRemoveRole={handleRemoveRole}
              onAddShift={handleAddShift}
              onRemoveShift={handleRemoveShift}
              onUpdateShiftField={handleUpdateShiftField}
              onUpdateNotes={(notes) => handleUpdateField('notes', notes)}
              onResetDefault={handleResetDefault}
            />

            <div className="xl:sticky xl:top-20">
              <WhatsAppTemplatePanel
                schedule={currentSchedule}
                selectedDateKey={selectedDateKey}
                outletConfigs={outletConfigs}
                schedulesMap={schedulesMap}
                options={waOptions}
                onChangeOptions={setWaOptions}
                onCopySuccess={() => {
                  setHeaderCopied(true);
                  setTimeout(() => setHeaderCopied(false), 2000);
                }}
              />
            </div>
          </div>
        )}

        {activeTab === 'divisions' && (
          <DivisionManpowerPanel
            selectedDateKey={selectedDateKey}
            selectedOutletId={selectedOutletId}
            onSelectOutlet={setSelectedOutletId}
            outletConfigs={outletConfigs}
            schedulesMap={schedulesMap}
            currentSchedule={currentSchedule}
            onUpdateQuotaCount={handleUpdateQuotaCount}
            onSetQuotaCount={handleSetQuotaCount}
            onSetMinOutletMp={handleSetMinOutletMp}
            onUpdateDivisionName={handleUpdateDivisionName}
            onToggleDivisionCasual={handleToggleDivisionCasual}
            onAddDivision={handleAddDivision}
            onRemoveDivision={handleRemoveDivision}
            onUpdateDivisionDeduction={handleUpdateDivisionDeduction}
            onApplyQuotaToSchedule={handleApplyQuotaTemplate}
            onRemoveCustomOutlet={handleRemoveCustomOutlet}
          />
        )}

        {activeTab === 'whatsapp' && (
          <div className="max-w-2xl mx-auto">
            <WhatsAppTemplatePanel
              schedule={currentSchedule}
              selectedDateKey={selectedDateKey}
              outletConfigs={outletConfigs}
              schedulesMap={schedulesMap}
              options={waOptions}
              onChangeOptions={setWaOptions}
              onCopySuccess={() => {
                setHeaderCopied(true);
                setTimeout(() => setHeaderCopied(false), 2000);
              }}
            />
          </div>
        )}

        {activeTab === 'timeline' && (
          <ShiftTimelineView schedule={currentSchedule} />
        )}

        {activeTab === 'import' && (
          <ImportWaTextView
            selectedDateKey={selectedDateKey}
            selectedOutletId={selectedOutletId}
            outletConfigs={outletConfigs}
            onApplyParsedSchedule={handleApplyParsedSchedule}
          />
        )}
      </main>

      <footer className="no-print border-t border-slate-200 bg-white mt-auto">
        <div className="mx-auto max-w-[1400px] px-4 py-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            Justus ShiftDesk · Manajemen Jadwal {Object.keys(outletConfigs).length} Outlet &amp; Laporan WA
          </span>
          <span>
            {user
              ? `Sinkronisasi cloud aktif (${user.email})`
              : 'Tersimpan otomatis di browser (masuk Google untuk sinkron cloud)'}
          </span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <ShiftDeskWorkspace />
    </AppErrorBoundary>
  );
}
