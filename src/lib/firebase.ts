import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  QuerySnapshot,
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { OutletConfig, OutletId, ScheduleData } from '../types/schedule';
import {
  VALID_OUTLET_ID_REGEX,
  computeScheduleMetrics,
  makeScheduleId,
} from '../utils/scheduleDefaults';

const firebaseConfig = {
  apiKey: 'AIzaSyDoFCUdz6JpoMPJwbe_EXAT5EtkkafANd8',
  authDomain: 'man-power-267ea.firebaseapp.com',
  projectId: 'man-power-267ea',
  storageBucket: 'man-power-267ea.firebasestorage.app',
  messagingSenderId: '500306915696',
  appId: '1:500306915696:web:094310cba3a0ff6bc51fb5',
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

export async function signInWithGoogle(): Promise<void> {
  await signInWithPopup(auth, googleProvider);
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

function isValidOutletId(rawId: unknown): rawId is string {
  return (
    typeof rawId === 'string' &&
    rawId.length >= 1 &&
    rawId.length <= 64 &&
    VALID_OUTLET_ID_REGEX.test(rawId)
  );
}

function normalizeOutletId(rawId: unknown): OutletId {
  const str = String(rawId || '');
  if (str === 'sh-fcl') return 'sh-the-barn';
  if (isValidOutletId(str)) return str;
  return 'sh-the-barn';
}

function parseOutletConfigsSnapshot(
  snap: QuerySnapshot
): Record<OutletId, OutletConfig> {
  const result: Record<OutletId, OutletConfig> = {};
  snap.forEach((docSnap) => {
    const data = docSnap.data();
    const rawId = String(data.outletId || '');
    if (!isValidOutletId(rawId)) return;
    const outletId = rawId === 'sh-fcl' ? 'sh-the-barn' : rawId;
    result[outletId] = {
      outletId,
      outletName: String(data.outletName || ''),
      minOutletMp: typeof data.minOutletMp === 'number' ? data.minOutletMp : 13,
      divisionQuotas: Array.isArray(data.divisionQuotas)
        ? data.divisionQuotas
        : [],
    };
  });
  return result;
}

export async function fetchUserOutletConfigs(
  uid: string
): Promise<Record<OutletId, OutletConfig>> {
  const path = `users/${uid}/outletConfigs`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return parseOutletConfigsSnapshot(snap);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeUserOutletConfigs(
  uid: string,
  onData: (configs: Record<OutletId, OutletConfig>) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `users/${uid}/outletConfigs`;
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(parseOutletConfigsSnapshot(snap));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    }
  );
}

export async function saveOutletConfigToFirestore(
  uid: string,
  config: OutletConfig
): Promise<void> {
  const path = `users/${uid}/outletConfigs/${config.outletId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'outletConfigs', config.outletId), {
      outletId: config.outletId,
      outletName: config.outletName.trim().slice(0, 80) || 'OUTLET',
      minOutletMp: Math.max(0, Math.min(500, Number(config.minOutletMp) || 13)),
      divisionQuotas: config.divisionQuotas.slice(0, 30),
      ownerId: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteOutletConfigFromFirestore(
  uid: string,
  outletId: OutletId
): Promise<void> {
  const path = `users/${uid}/outletConfigs/${outletId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'outletConfigs', outletId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function parseSchedulesSnapshot(
  snap: QuerySnapshot
): Record<string, ScheduleData> {
  const result: Record<string, ScheduleData> = {};
  snap.forEach((docSnap) => {
    const data = docSnap.data();
    const outletId = normalizeOutletId(data.outletId);
    const dateKey = String(data.dateKey || '');
    const scheduleId = makeScheduleId(dateKey, outletId);
    const rawName = String(data.outletName || '');
    const outletName =
      rawName.toUpperCase() === 'JUSTUS SH FCL' ? 'SH THE BARN' : rawName;
    result[scheduleId] = {
      dateKey,
      outletId,
      outlet: outletName,
      dateLabel: String(data.dateLabel || ''),
      offCount: Number(data.offCount) || 0,
      sickCount: Number(data.sickCount) || 0,
      staffDayOff: String(data.staffDayOff || '-'),
      staffSick: String(data.staffSick || '-'),
      divisionDeductions: Array.isArray(data.divisionDeductions)
        ? data.divisionDeductions
        : [],
      notes: String(data.notes || ''),
      shifts: Array.isArray(data.shifts) ? data.shifts : [],
    };
  });
  return result;
}

export async function fetchUserSchedules(
  uid: string
): Promise<Record<string, ScheduleData>> {
  const path = `users/${uid}/schedules`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return parseSchedulesSnapshot(snap);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeUserSchedules(
  uid: string,
  onData: (schedules: Record<string, ScheduleData>) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `users/${uid}/schedules`;
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(parseSchedulesSnapshot(snap));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    }
  );
}

export async function saveDailyScheduleToFirestore(
  uid: string,
  schedule: ScheduleData
): Promise<void> {
  const scheduleId = makeScheduleId(schedule.dateKey, schedule.outletId);
  const path = `users/${uid}/schedules/${scheduleId}`;
  const metrics = computeScheduleMetrics(schedule);
  try {
    await setDoc(doc(db, 'users', uid, 'schedules', scheduleId), {
      scheduleId,
      dateKey: schedule.dateKey,
      dateLabel: (schedule.dateLabel || schedule.dateKey).slice(0, 80),
      outletId: schedule.outletId,
      outletName: (schedule.outlet || 'OUTLET').slice(0, 80),
      offCount: Math.max(0, Number(schedule.offCount) || 0),
      sickCount: Math.max(0, Number(schedule.sickCount) || 0),
      staffDayOff: (schedule.staffDayOff || '-').slice(0, 200),
      staffSick: (schedule.staffSick || '-').slice(0, 200),
      divisionDeductions: (schedule.divisionDeductions || []).slice(0, 30),
      notes: (schedule.notes || '').slice(0, 500),
      shifts: schedule.shifts.slice(0, 15),
      staffInCharge: metrics.staffInCharge,
      casualCount: metrics.casualCount,
      totalMp: metrics.totalMp,
      ownerId: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDailyScheduleFromFirestore(
  uid: string,
  scheduleId: string
): Promise<void> {
  const path = `users/${uid}/schedules/${scheduleId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'schedules', scheduleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

