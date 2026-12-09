import { useCallback, useEffect, useState } from 'react';
import { firebaseEnabled, getFirebase } from '../lib/firebase';

export interface AuthUser {
  uid: string;
  name: string;
  photoURL: string | null;
}

/**
 * Google sign-in via Firebase Auth. Firebase is only loaded after the user
 * signs in once (we remember that hint in localStorage), so anonymous
 * visitors never download the SDK.
 */
export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseEnabled || localStorage.getItem('amberox:signedIn') !== '1') return;
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    void (async () => {
      const { auth } = await getFirebase();
      const { onAuthStateChanged } = await import('firebase/auth');
      if (cancelled) return;
      unsubscribe = onAuthStateChanged(auth, (u) => {
        setUser(u ? { uid: u.uid, name: u.displayName ?? 'You', photoURL: u.photoURL } : null);
      });
    })();
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  const signIn = useCallback(async (): Promise<AuthUser | null> => {
    setBusy(true);
    setError(null);
    try {
      const { auth } = await getFirebase();
      const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');
      const { user: u } = await signInWithPopup(auth, new GoogleAuthProvider());
      const next = { uid: u.uid, name: u.displayName ?? 'You', photoURL: u.photoURL };
      localStorage.setItem('amberox:signedIn', '1');
      setUser(next);
      return next;
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setError('Sign-in failed. Please allow pop-ups and try again.');
      }
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    const { auth } = await getFirebase();
    const { signOut: firebaseSignOut } = await import('firebase/auth');
    await firebaseSignOut(auth);
    localStorage.removeItem('amberox:signedIn');
    setUser(null);
  }, []);

  return { user, busy, error, signIn, signOut, enabled: firebaseEnabled };
}
