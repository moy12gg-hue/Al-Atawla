import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

// Validation bounds synced verbatim with firebase-blueprint.json & firestore.rules
export const LIMITS = {
  idMax: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  nameArMax: 120,
  nameEnMax: 120,
  catNameMax: 80,
  taglineMax: 160,
  addressMax: 240,
  orderAddressMax: 300,
  hoursMax: 160,
  phoneMax: 25,
  phonePattern: /^[0-9+\-\s()]+$/,
  whatsappMax: 20,
  whatsappPattern: /^[0-9+]+$/,
  mapUrlMax: 500,
  currencyMax: 16,
  descriptionMax: 600,
  noteMax: 240,
  orderNotesMax: 500,
  lineNotesMax: 300,
  imageUrlMax: 200000,
  maxVariants: 12,
  maxAddons: 16,
  maxBadges: 5,
  maxOrderItems: 40,
  maxFavorites: 150,
  referenceMax: 40,
  couponCodeMax: 40,
  closedMsgMax: 240,
  reviewAuthorMin: 2,
  reviewAuthorMax: 60,
  reviewCommentMax: 500,
  shiftLabelMax: 80,
  zoneNameMax: 80,
  maxDeliveryZones: 40,
  deliveryZoneMax: 100,
  estimatedDeliveryMax: 80,
  minOrderAmountMax: 50000,
  cashierEmailMax: 160,
  cashierNameMax: 80,
} as const;

export function clampStr(val: string | undefined, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

export function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, LIMITS.idMax);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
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

export function isQuotaExceededError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.toLowerCase().includes('quota exceeded');
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}
