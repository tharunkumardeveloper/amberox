import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

/** True when the Firebase web config is present; otherwise saving is disabled. */
export const firebaseEnabled = Boolean(config.apiKey && config.projectId && config.appId);

interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

let servicesPromise: Promise<FirebaseServices> | null = null;

/**
 * Lazily loads and initialises Firebase Auth and Firestore. The SDK is only
 * downloaded when the user first signs in or opens saved plans, which keeps
 * the initial bundle small for the many users who never sign in.
 */
export function getFirebase(): Promise<FirebaseServices> {
  if (!firebaseEnabled) return Promise.reject(new Error('Saving is not configured.'));
  servicesPromise ??= (async () => {
    const [{ initializeApp }, { getAuth }, { getFirestore }] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('firebase/firestore'),
    ]);
    const app = initializeApp(config);
    return { app, auth: getAuth(app), db: getFirestore(app) };
  })();
  return servicesPromise;
}
