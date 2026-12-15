import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  inMemoryPersistence,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const configuredFirestoreDbId =
  'firestoreDatabaseId' in firebaseConfig &&
  typeof (firebaseConfig as { firestoreDatabaseId?: unknown }).firestoreDatabaseId === 'string' &&
  (firebaseConfig as { firestoreDatabaseId: string }).firestoreDatabaseId.trim().length > 0
    ? (firebaseConfig as { firestoreDatabaseId: string }).firestoreDatabaseId.trim()
    : undefined;

export const hasFirestoreDatabase = Boolean(configuredFirestoreDbId);

const app = initializeApp(firebaseConfig);
export const db = configuredFirestoreDbId
  ? getFirestore(app, configuredFirestoreDbId)
  : getFirestore(app);
export const auth = getAuth(app);

// Standard Firebase Google Sign-In (basic OpenID profile + email only — works for any Gmail account)
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let persistenceReadyPromise: Promise<void> | null = null;

function ensureAuthPersistence(): Promise<void> {
  if (!persistenceReadyPromise) {
    persistenceReadyPromise = setPersistence(auth, browserLocalPersistence)
      .catch(() => setPersistence(auth, browserSessionPersistence))
      .catch(() => setPersistence(auth, inMemoryPersistence))
      .catch(() => undefined);
  }
  return persistenceReadyPromise;
}

void ensureAuthPersistence();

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

async function testConnection() {
  if (!hasFirestoreDatabase) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export interface GoogleSignInOptions {
  loginHint?: string;
  forceSelectAccount?: boolean;
}

export async function signInWithGoogleAccount(
  options: GoogleSignInOptions = {}
): Promise<User> {
  await ensureAuthPersistence();
  const provider = new GoogleAuthProvider();
  const params: Record<string, string> = {};
  if (options.loginHint?.trim()) {
    params.login_hint = options.loginHint.trim();
  }
  if (options.forceSelectAccount !== false) {
    params.prompt = 'select_account';
  }
  if (Object.keys(params).length > 0) {
    provider.setCustomParameters(params);
  }

  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutGoogleAccount() {
  return signOut(auth);
}

export function formatGoogleAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');

  if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
    return 'Browser blocked the Google Sign-In popup. Allow popups for this app or open the app directly in Chrome/Safari and tap Sign in with Google again.';
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    msg.includes('popup-closed-by-user')
  ) {
    return 'Google Sign-In popup closed before completing. Tap Sign in with Google again or continue watching directly.';
  }
  if (msg.includes('access_denied') || msg.includes('403')) {
    return 'Google OAuth consent screen is still in Testing mode on your Google Cloud project. Click "Publish App" once under Google Cloud Console -> Google Auth Platform -> Audience to allow every Gmail account.';
  }
  if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain "${host}" is not yet authorized in Firebase Auth. Open from the main app URL or add this domain in Firebase Console -> Authentication -> Settings -> Authorized domains.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google Sign-In provider is not enabled yet in Firebase Console -> Authentication -> Sign-in method.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Google Sign-In. Check your internet connection and retry.';
  }
  if (code) {
    return `Google Sign-In could not finish (${code}). Please retry or continue watching directly.`;
  }
  return 'Could not complete Google Sign-In right now. Please allow popups and try again.';
}
