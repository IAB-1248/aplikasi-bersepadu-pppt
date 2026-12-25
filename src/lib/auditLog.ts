import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';

export const AUDIT_LOGS_COLLECTION = 'audit_logs';
export const MAX_AUDIT_RECORDS = 200;

export type AuditAction =
  | 'Log masuk'
  | 'Log keluar'
  | 'Lancarkan Aplikasi PPMIK'
  | 'Lancarkan Aplikasi PMPIAB';

export interface AuditLogEntry {
  id: string;
  email: string;
  uid: string;
  action: AuditAction | string;
  createdAtMs: number;
}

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

function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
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
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const MALAY_MONTHS = [
  'Jan',
  'Feb',
  'Mac',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Ogo',
  'Sep',
  'Okt',
  'Nov',
  'Dis',
] as const;

export function formatMalayDateTime(ms: number): string {
  const date = new Date(ms);
  const day = date.getDate();
  const month = MALAY_MONTHS[date.getMonth()];
  const year = date.getFullYear();
  const hours24 = date.getHours();
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hours12}:${minutes} ${period}`;
}

export function getLocalDateKey(ms: number): string {
  const date = new Date(ms);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function recordAuditLog(user: User, action: AuditAction): Promise<void> {
  const writePromise = (async () => {
    try {
      const providerEmail = user.providerData.find((p) => p.email)?.email;
      const email = user.email || providerEmail || user.uid;
      await addDoc(collection(db, AUDIT_LOGS_COLLECTION), {
        email,
        uid: user.uid,
        action,
        timestamp: serverTimestamp(),
      });
    } catch (error) {
      // Log structured diagnostic info without blocking sign-in, sign-out, or app launch
      const errInfo = buildFirestoreErrorInfo(error, OperationType.CREATE, AUDIT_LOGS_COLLECTION);
      console.error('Firestore Error: ', JSON.stringify(errInfo));
    }
  })();

  await Promise.race([
    writePromise,
    new Promise<void>((resolve) => {
      setTimeout(resolve, 1000);
    }),
  ]);
}

export function subscribeToAuditLogs(
  onData: (logs: AuditLogEntry[]) => void,
  onError: (message: string) => void
): () => void {
  // Fetch slightly above MAX_AUDIT_RECORDS so the Admin session can prune excess oldest records
  const auditQuery = query(
    collection(db, AUDIT_LOGS_COLLECTION),
    orderBy('timestamp', 'desc'),
    limit(MAX_AUDIT_RECORDS + 100)
  );

  let isPruning = false;

  const unsubscribe = onSnapshot(
    auditQuery,
    (snapshot) => {
      const docs = snapshot.docs;

      // Enforce hard 200-record ceiling in Firestore to conserve database storage
      if (docs.length > MAX_AUDIT_RECORDS && !isPruning) {
        isPruning = true;
        const excessDocs = docs.slice(MAX_AUDIT_RECORDS);
        const batch = writeBatch(db);
        excessDocs.forEach((docSnap) => {
          batch.delete(docSnap.ref);
        });
        void batch
          .commit()
          .catch((err) => {
            const errInfo = buildFirestoreErrorInfo(
              err,
              OperationType.DELETE,
              AUDIT_LOGS_COLLECTION
            );
            console.error('Firestore Error: ', JSON.stringify(errInfo));
          })
          .finally(() => {
            isPruning = false;
          });
      }

      const latestLogs: AuditLogEntry[] = docs.slice(0, MAX_AUDIT_RECORDS).map((docSnap) => {
        const data = docSnap.data();
        const ts = data.timestamp;
        let createdAtMs = Date.now();
        if (ts instanceof Timestamp) {
          createdAtMs = ts.toMillis();
        } else if (ts && typeof ts === 'object' && 'toMillis' in ts) {
          createdAtMs = (ts as { toMillis: () => number }).toMillis();
        }

        return {
          id: docSnap.id,
          email: typeof data.email === 'string' && data.email ? data.email : String(data.uid ?? '-'),
          uid: typeof data.uid === 'string' ? data.uid : '',
          action: typeof data.action === 'string' ? data.action : '-',
          createdAtMs,
        };
      });

      onData(latestLogs);
    },
    (error) => {
      const errInfo = buildFirestoreErrorInfo(error, OperationType.LIST, AUDIT_LOGS_COLLECTION);
      console.error('Firestore Error: ', JSON.stringify(errInfo));

      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code: unknown }).code)
          : '';

      if (code === 'permission-denied') {
        onError(
          'Akses pangkalan data log audit ditolak oleh peraturan Firestore.'
        );
      } else {
        onError('Gagal memuatkan rekod log audit daripada pangkalan data.');
      }
    }
  );

  return unsubscribe;
}
