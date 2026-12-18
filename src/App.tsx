/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Component, ErrorInfo, ReactNode, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { AuthOutletGate } from './components/AuthOutletGate';
import { DivisionManpowerPanel } from './components/DivisionManpowerPanel';
import { ImportWaTextView } from './components/ImportWaTextView';
import { OutletDateBar } from './components/OutletDateBar';
import { ScheduleTableView } from './components/ScheduleTableView';
import { ShiftTimelineView } from './components/ShiftTimelineView';
import { SummaryStrip } from './components/SummaryStrip';
import { TopBar } from './components/TopBar';
import { UploadScheduleModal } from './components/UploadScheduleModal';
import { WhatsAppTemplatePanel } from './components/WhatsAppTemplatePanel';
import {
  auth,
  deleteDailyScheduleFromFirestore,
  saveDailyScheduleToFirestore,
  saveOutletConfigToFirestore,
  signInWithGoogle,
  signOutGoogle,
  subscribeUserOutletConfigs,
  subscribeUserSchedules,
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
  generateOutletAllDatesWhatsAppText,
  generateWhatsAppText,
  hasScheduleContent,
  makeScheduleId,
} from './utils/scheduleDefaults';

const STORAGE_DRAFT_SCHEDULES_KEY = 'justus_shiftdesk_draft_schedules_v4';
const STORAGE_DRAFT_CONFIGS_KEY = 'justus_shiftdesk_draft_configs_v4';
const STORAGE_CLEARED_DEFAULTS_KEY = 'justus_shiftdesk_cleared_defaults_v1';

function loadClearedDefaultIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_CLEARED_DEFAULTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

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

function loadDraftOutletConfigs(): Record<OutletId, OutletConfig> {
  try {
    const raw = localStorage.getItem(STORAGE_DRAFT_CONFIGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<Record<OutletId, OutletConfig>>;
    const result: Record<OutletId, OutletConfig> = {};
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
      result[key] = sanitizeOutletConfig(key, value);
    }
    return result;
  } catch {
    return {};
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

function loadDraftSchedules(): Record<string, ScheduleData> {
  try {
    const raw = localStorage.getItem(STORAGE_DRAFT_SCHEDULES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ScheduleData>;
    const normalized: Record<string, ScheduleData> = {};
    if (parsed && typeof parsed === 'object') {
      for (const v of Object.values(parsed)) {
        if (v && Array.isArray(v.shifts)) {
          const norm = normalizeSchedule(v);
          const cleanKey = makeScheduleId(norm.dateKey, norm.outletId);
          normalized[cleanKey] = norm;
        }
      }
    }
    return normalized;
  } catch {
    return {};
  }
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
  const [hasConfirmedOutlet, setHasConfirmedOutlet] = useState(false);

  // Cloud snapshot state (updated exclusively by onSnapshot; never clobbers drafts)
  const [cloudOutletConfigs, setCloudOutletConfigs] = useState<
    Record<OutletId, OutletConfig>
  >({});
  const [cloudSchedulesMap, setCloudSchedulesMap] = useState<
    Record<string, ScheduleData>
  >({});

  // Isolated per-outlet local draft state (immune to onSnapshot from other outlets)
  const [draftOutletConfigs, setDraftOutletConfigs] = useState<
    Record<OutletId, OutletConfig>
  >(loadDraftOutletConfigs);
  const [draftSchedulesMap, setDraftSchedulesMap] = useState<
    Record<string, ScheduleData>
  >(loadDraftSchedules);

  const [activeTab, setActiveTab] = useState<ActiveWorkspaceTab>('overview');
  const [headerCopied, setHeaderCopied] = useState(false);
  const [waOptions, setWaOptions] = useState<WaFormatOptions>({
    scope: 'single',
    style: 'standard',
    includeStaffNames: true,
    includeEndTime: false,
    includeRoleSummary: false,
    includeUnscheduledOutlets: false,
    excludedDateKeys: [],
  });

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [syncState, setSyncState] = useState<
    'live' | 'saving' | 'saved' | 'error'
  >('live');
  const [syncError, setSyncError] = useState('');

  const [clearedDefaultIds, setClearedDefaultIds] = useState<string[]>(
    loadClearedDefaultIds
  );
  const [isSubmittingSchedule, setIsSubmittingSchedule] = useState(false);
  const [isDeletingSchedule, setIsDeletingSchedule] = useState(false);
  const [scheduleSubmitFeedback, setScheduleSubmitFeedback] = useState('');
  const [isSubmittingDivision, setIsSubmittingDivision] = useState(false);
  const [divisionSubmitFeedback, setDivisionSubmitFeedback] = useState('');
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

  useEffect(() => {
    void testFirestoreConnection();

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setHasConfirmedOutlet(false);
        setCloudOutletConfigs({});
        setCloudSchedulesMap({});
        setSyncError('');
      }
    });

    return unsubscribe;
  }, []);

  // Real-time onSnapshot listeners gated on authReady && user.
  // Updates ONLY cloud* states; ongoing local edits in draft* states are never overwritten.
  useEffect(() => {
    if (!authReady || !user) return;

    const unsubConfigs = subscribeUserOutletConfigs(
      user.uid,
      (nextConfigs) => {
        setCloudOutletConfigs(nextConfigs);
        setSyncState('live');
        setSyncError('');
      },
      (err) => {
        setSyncState('error');
        setSyncError(err.message);
      }
    );

    const unsubSchedules = subscribeUserSchedules(
      user.uid,
      (nextSchedules) => {
        setCloudSchedulesMap(nextSchedules);
        setSyncState('live');
        setSyncError('');
      },
      (err) => {
        setSyncState('error');
        setSyncError(err.message);
      }
    );

    return () => {
      unsubConfigs();
      unsubSchedules();
    };
  }, [authReady, user]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_DRAFT_CONFIGS_KEY,
        JSON.stringify(draftOutletConfigs)
      );
    } catch {
      // Ignore quota errors
    }
  }, [draftOutletConfigs]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_DRAFT_SCHEDULES_KEY,
        JSON.stringify(draftSchedulesMap)
      );
    } catch {
      // Ignore quota errors
    }
  }, [draftSchedulesMap]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_CLEARED_DEFAULTS_KEY,
        JSON.stringify(clearedDefaultIds)
      );
    } catch {
      // Ignore quota errors
    }
  }, [clearedDefaultIds]);

  const outletConfigs = useMemo<Record<OutletId, OutletConfig>>(
    () => ({
      ...DEFAULT_OUTLET_CONFIGS,
      ...cloudOutletConfigs,
      ...draftOutletConfigs,
    }),
    [cloudOutletConfigs, draftOutletConfigs]
  );

  const schedulesMap = useMemo<Record<string, ScheduleData>>(() => {
    const defaultId = makeScheduleId(DEFAULT_DATE_KEY, 'sh-the-barn');
    const base: Record<string, ScheduleData> = clearedDefaultIds.includes(defaultId)
      ? {}
      : { [defaultId]: DEFAULT_SCHEDULE };
    return {
      ...base,
      ...cloudSchedulesMap,
      ...draftSchedulesMap,
    };
  }, [cloudSchedulesMap, draftSchedulesMap, clearedDefaultIds]);

  const draftScheduleIds = useMemo(
    () => new Set(Object.keys(draftSchedulesMap)),
    [draftSchedulesMap]
  );

  const scheduleId = makeScheduleId(selectedDateKey, selectedOutletId);
  const activeOutletConfig =
    outletConfigs[selectedOutletId] || DEFAULT_OUTLET_CONFIGS['sh-the-barn'];
  const currentSchedule: ScheduleData =
    schedulesMap[scheduleId] ||
    createBlankSchedule(selectedDateKey, activeOutletConfig);

  const hasUnsavedSchedule = Boolean(draftSchedulesMap[scheduleId]);
  const hasFilledForm =
    hasScheduleContent(currentSchedule) ||
    Boolean(draftSchedulesMap[scheduleId]) ||
    Boolean(cloudSchedulesMap[scheduleId]);
  const hasUnsavedDivisionConfig = Boolean(draftOutletConfigs[selectedOutletId]);
  const hasUnsavedDivisionChanges =
    hasUnsavedDivisionConfig || hasUnsavedSchedule;

  const updateCurrentSchedule = (
    updater: (prev: ScheduleData) => ScheduleData
  ) => {
    setScheduleSubmitFeedback('');
    setDraftSchedulesMap((prev) => {
      const defaultId = makeScheduleId(DEFAULT_DATE_KEY, 'sh-the-barn');
      const base =
        prev[scheduleId] ||
        cloudSchedulesMap[scheduleId] ||
        (scheduleId === defaultId && !clearedDefaultIds.includes(defaultId)
          ? DEFAULT_SCHEDULE
          : createBlankSchedule(selectedDateKey, activeOutletConfig));
      const updated = updater(base);
      return {
        ...prev,
        [scheduleId]: {
          ...updated,
          outletId: activeOutletConfig.outletId,
          outlet: activeOutletConfig.outletName,
        },
      };
    });
  };

  const updateOutletConfig = (
    outletId: OutletId,
    updater: (prev: OutletConfig) => OutletConfig
  ) => {
    setDivisionSubmitFeedback('');
    setDraftOutletConfigs((prev) => {
      const base =
        prev[outletId] ||
        cloudOutletConfigs[outletId] ||
        DEFAULT_OUTLET_CONFIGS[outletId] ||
        activeOutletConfig;
      const updated = updater(base);
      return { ...prev, [outletId]: updated };
    });
  };

  const handleSubmitSchedule = async () => {
    if (!user) return;
    const payload: ScheduleData = {
      ...currentSchedule,
      dateKey: selectedDateKey,
      outletId: activeOutletConfig.outletId,
      outlet: activeOutletConfig.outletName,
    };
    setIsSubmittingSchedule(true);
    setSyncState('saving');
    try {
      await saveDailyScheduleToFirestore(user.uid, payload);
      setCloudSchedulesMap((prev) => ({ ...prev, [scheduleId]: payload }));
      setDraftSchedulesMap((prev) => {
        if (!prev[scheduleId]) return prev;
        const next = { ...prev };
        delete next[scheduleId];
        return next;
      });
      setSyncState('saved');
      setSyncError('');
      setScheduleSubmitFeedback(
        `Data ${activeOutletConfig.outletName} berhasil di-submit ke cloud!`
      );
      window.setTimeout(() => setScheduleSubmitFeedback(''), 3500);
    } catch (err) {
      setSyncState('error');
      setSyncError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal.');
    } finally {
      setIsSubmittingSchedule(false);
    }
  };

  const handleDeleteScheduleForm = async () => {
    if (!hasFilledForm) return;
    const defaultId = makeScheduleId(DEFAULT_DATE_KEY, 'sh-the-barn');
    const hadCloud = Boolean(cloudSchedulesMap[scheduleId]);

    setIsDeletingSchedule(true);
    setScheduleSubmitFeedback('');

    try {
      if (hadCloud && user) {
        setSyncState('saving');
        await deleteDailyScheduleFromFirestore(user.uid, scheduleId);
        setCloudSchedulesMap((prev) => {
          if (!prev[scheduleId]) return prev;
          const next = { ...prev };
          delete next[scheduleId];
          return next;
        });
        setSyncState('saved');
        setSyncError('');
      }

      setDraftSchedulesMap((prev) => {
        if (!prev[scheduleId]) return prev;
        const next = { ...prev };
        delete next[scheduleId];
        return next;
      });

      if (scheduleId === defaultId) {
        setClearedDefaultIds((prev) =>
          prev.includes(defaultId) ? prev : [...prev, defaultId]
        );
      }

      setScheduleSubmitFeedback(
        `Form tanggal ${currentSchedule.dateLabel || selectedDateKey} berhasil dihapus.`
      );
      window.setTimeout(() => setScheduleSubmitFeedback(''), 3500);
    } catch (err) {
      setSyncState('error');
      setSyncError(
        err instanceof Error ? err.message : 'Gagal menghapus form tanggal.'
      );
    } finally {
      setIsDeletingSchedule(false);
    }
  };

  const handleSubmitDivisionData = async () => {
    if (!user) return;
    setIsSubmittingDivision(true);
    setSyncState('saving');
    try {
      await saveOutletConfigToFirestore(user.uid, activeOutletConfig);
      setCloudOutletConfigs((prev) => ({
        ...prev,
        [selectedOutletId]: activeOutletConfig,
      }));
      setDraftOutletConfigs((prev) => {
        if (!prev[selectedOutletId]) return prev;
        const next = { ...prev };
        delete next[selectedOutletId];
        return next;
      });

      if (draftSchedulesMap[scheduleId]) {
        const schedPayload: ScheduleData = {
          ...currentSchedule,
          dateKey: selectedDateKey,
          outletId: activeOutletConfig.outletId,
          outlet: activeOutletConfig.outletName,
        };
        await saveDailyScheduleToFirestore(user.uid, schedPayload);
        setCloudSchedulesMap((prev) => ({
          ...prev,
          [scheduleId]: schedPayload,
        }));
        setDraftSchedulesMap((prev) => {
          const next = { ...prev };
          delete next[scheduleId];
          return next;
        });
      }

      setSyncState('saved');
      setSyncError('');
      setDivisionSubmitFeedback(
        `Kuota divisi ${activeOutletConfig.outletName} berhasil di-submit!`
      );
      window.setTimeout(() => setDivisionSubmitFeedback(''), 3500);
    } catch (err) {
      setSyncState('error');
      setSyncError(err instanceof Error ? err.message : 'Gagal menyimpan kuota.');
    } finally {
      setIsSubmittingDivision(false);
    }
  };

  const handleAddOutlet = (outletName: string, minOutletMp: number) => {
    const newId = createOutletIdFromName(outletName, Object.keys(outletConfigs));
    const newConfig = createDefaultOutletConfig(newId, outletName, minOutletMp);
    setDraftOutletConfigs((prev) => ({
      ...prev,
      [newId]: newConfig,
    }));
    setSelectedOutletId(newId);
    if (user) {
      setSyncState('saving');
      void saveOutletConfigToFirestore(user.uid, newConfig)
        .then(() => {
          setCloudOutletConfigs((prev) => ({ ...prev, [newId]: newConfig }));
          setDraftOutletConfigs((prev) => {
            const next = { ...prev };
            delete next[newId];
            return next;
          });
          setSyncState('saved');
          setSyncError('');
        })
        .catch((err) => {
          setSyncState('error');
          setSyncError(err instanceof Error ? err.message : 'Gagal menyimpan outlet.');
        });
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
        : waOptions.scope === 'outlet-all-dates'
          ? generateOutletAllDatesWhatsAppText(
              activeOutletConfig,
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
    const defaultId = makeScheduleId(DEFAULT_DATE_KEY, 'sh-the-barn');
    if (
      selectedDateKey === DEFAULT_DATE_KEY &&
      selectedOutletId === 'sh-the-barn'
    ) {
      setClearedDefaultIds((prev) => prev.filter((id) => id !== defaultId));
      updateCurrentSchedule(() => DEFAULT_SCHEDULE);
    } else {
      updateCurrentSchedule(() =>
        createScheduleFromOutletConfig(selectedDateKey, activeOutletConfig)
      );
    }
  };

  const handleApplyParsedSchedule = (parsed: ScheduleData) => {
    const lockedSchedule: ScheduleData = {
      ...parsed,
      outletId: activeOutletConfig.outletId,
      outlet: activeOutletConfig.outletName,
    };
    const targetId = makeScheduleId(lockedSchedule.dateKey, activeOutletConfig.outletId);
    setDraftSchedulesMap((prev) => ({ ...prev, [targetId]: lockedSchedule }));
    setSelectedDateKey(lockedSchedule.dateKey);
    setActiveTab('overview');
  };

  const handleApplyUploadedSchedules = (uploadedList: ScheduleData[]) => {
    if (uploadedList.length === 0) return;
    const defaultId = makeScheduleId(DEFAULT_DATE_KEY, 'sh-the-barn');

    setDraftSchedulesMap((prev) => {
      const next = { ...prev };
      for (const item of uploadedList) {
        const locked: ScheduleData = {
          ...item,
          outletId: activeOutletConfig.outletId,
          outlet: activeOutletConfig.outletName,
        };
        const id = makeScheduleId(locked.dateKey, activeOutletConfig.outletId);
        next[id] = locked;
      }
      return next;
    });

    if (
      uploadedList.some(
        (s) =>
          makeScheduleId(s.dateKey, activeOutletConfig.outletId) === defaultId
      )
    ) {
      setClearedDefaultIds((prev) => prev.filter((id) => id !== defaultId));
    }

    setSelectedDateKey(uploadedList[0].dateKey);
    setActiveTab('overview');
    setScheduleSubmitFeedback(
      `${uploadedList.length} tanggal jadwal berhasil diisi otomatis ke draf ${activeOutletConfig.outletName}! Periksa lalu klik Submit.`
    );
    window.setTimeout(() => setScheduleSubmitFeedback(''), 5000);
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
    setIsSigningIn(true);
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan Google. Pastikan pop-up diizinkan.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutGoogle();
      setHasConfirmedOutlet(false);
    } catch (err) {
      console.error('Sign-Out failed:', err);
    }
  };

  if (!authReady || !user || !hasConfirmedOutlet) {
    return (
      <AuthOutletGate
        authReady={authReady}
        user={user}
        authError={authError}
        isSigningIn={isSigningIn}
        onSignInGoogle={handleSignIn}
        onSignOutGoogle={handleSignOut}
        selectedDateKey={selectedDateKey}
        onChangeDateKey={setSelectedDateKey}
        selectedOutletId={selectedOutletId}
        onSelectOutlet={setSelectedOutletId}
        outletConfigs={outletConfigs}
        draftSchedulesMap={draftSchedulesMap}
        cloudSchedulesMap={cloudSchedulesMap}
        onAddOutlet={handleAddOutlet}
        onConfirmEnterWorkspace={() => {
          setHasConfirmedOutlet(true);
          setActiveTab('overview');
        }}
        syncError={syncError}
      />
    );
  }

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
              <span className="font-semibold text-teal-800">
                {activeOutletConfig.outletName}
              </span>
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

        {syncError && (
          <div className="no-print rounded-md border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
            Kendala sinkronisasi Firestore: {syncError}
          </div>
        )}

        {/* Date Picker, Locked Outlet & Cloud Sync Bar */}
        <OutletDateBar
          selectedDateKey={selectedDateKey}
          onChangeDateKey={setSelectedDateKey}
          selectedOutletId={selectedOutletId}
          outletConfigs={outletConfigs}
          schedulesMap={schedulesMap}
          draftScheduleIds={draftScheduleIds}
          onApplyQuotaTemplate={handleApplyQuotaTemplate}
          onOpenUploadSchedule={() => setIsUploadModalOpen(true)}
          user={user}
          syncState={syncState}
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
              hasUnsavedChanges={hasUnsavedSchedule}
              hasFilledForm={hasFilledForm}
              isSubmitting={isSubmittingSchedule}
              isDeletingSchedule={isDeletingSchedule}
              submitFeedback={scheduleSubmitFeedback}
              onSubmitSchedule={handleSubmitSchedule}
              onDeleteScheduleForm={handleDeleteScheduleForm}
              onOpenUploadSchedule={() => setIsUploadModalOpen(true)}
            />

            <div className="xl:sticky xl:top-20">
              <WhatsAppTemplatePanel
                schedule={currentSchedule}
                activeOutletConfig={activeOutletConfig}
                selectedDateKey={selectedDateKey}
                onChangeDateKey={setSelectedDateKey}
                outletConfigs={outletConfigs}
                schedulesMap={schedulesMap}
                draftScheduleIds={draftScheduleIds}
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
            hasUnsavedDivisionChanges={hasUnsavedDivisionChanges}
            isSubmittingDivision={isSubmittingDivision}
            divisionSubmitFeedback={divisionSubmitFeedback}
            onSubmitDivisionData={handleSubmitDivisionData}
          />
        )}

        {activeTab === 'whatsapp' && (
          <div className="max-w-2xl mx-auto">
            <WhatsAppTemplatePanel
              schedule={currentSchedule}
              activeOutletConfig={activeOutletConfig}
              selectedDateKey={selectedDateKey}
              onChangeDateKey={setSelectedDateKey}
              outletConfigs={outletConfigs}
              schedulesMap={schedulesMap}
              draftScheduleIds={draftScheduleIds}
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
            Live Sync onSnapshot aktif ({user.email}) · Draf outlet terisolasi sebelum Submit
          </span>
        </div>
      </footer>

      <UploadScheduleModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        selectedDateKey={selectedDateKey}
        activeOutletConfig={activeOutletConfig}
        onApplySchedules={handleApplyUploadedSchedules}
      />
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
