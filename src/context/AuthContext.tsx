import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { BOOTSTRAPPED_ADMIN_EMAIL, OPTIONAL_PHONE_REGEX } from '../data/catalog';
import type { UserProfile } from '../types/academy';

export interface PendingProfileDetails {
  displayName?: string;
  phone?: string;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  signingIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: (
    details?: PendingProfileDetails,
    options?: { requireAdmin?: boolean }
  ) => Promise<{ ok: boolean; isAdmin: boolean }>;
  signOut: () => Promise<void>;
  updateProfileDetails: (displayName: string, phone: string) => Promise<void>;
  ensureUserProfileDoc: (targetUser?: User, details?: PendingProfileDetails) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function sanitizeName(raw: string | null | undefined, email: string | null | undefined): string {
  const base = (raw || email?.split('@')[0] || 'Student').trim().slice(0, 80);
  return base.length >= 2 ? base : 'Student';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Deduplicate concurrent profile creations/updates between signInWithPopup & onAuthStateChanged
  const syncPromiseRef = useRef<Promise<void> | null>(null);
  // Skip auto profile sync while checking whether an admin login attempt is authorized
  const verifyingAdminRef = useRef(false);

  const ensureUserProfileDoc = useCallback(
    async (targetUser?: User, details?: PendingProfileDetails): Promise<void> => {
      const activeUser = targetUser ?? auth.currentUser;
      const activeEmail = activeUser?.email;
      if (!activeUser || !activeEmail) return;

      const runSync = async () => {
        // Bail out if user signed out (e.g., rejected non-admin attempt) before this queued sync ran
        if (!auth.currentUser || auth.currentUser.uid !== activeUser.uid) return;

        const cleanInputName = details?.displayName?.trim().slice(0, 80) || '';
        const cleanInputPhone = details?.phone?.trim().slice(0, 24) || '';
        const validPhone = OPTIONAL_PHONE_REGEX.test(cleanInputPhone) ? cleanInputPhone : '';

        const profilePath = `users/${activeUser.uid}`;
        const userRef = doc(db, 'users', activeUser.uid);

        try {
          const snap = await getDoc(userRef);
          if (snap.exists()) {
            const existing = snap.data() as UserProfile;
            const nextName = cleanInputName.length >= 2 ? cleanInputName : existing.displayName;
            const nextPhone = validPhone.length >= 7 ? validPhone : existing.phone;

            if (
              activeUser.emailVerified &&
              (nextName !== existing.displayName || nextPhone !== existing.phone)
            ) {
              await updateDoc(userRef, {
                displayName: nextName,
                phone: nextPhone,
                updatedAt: serverTimestamp(),
              });
              setProfile({ ...existing, displayName: nextName, phone: nextPhone });
            } else {
              setProfile(existing);
            }
          } else if (activeUser.emailVerified) {
            const newDoc = {
              uid: activeUser.uid,
              displayName: sanitizeName(
                cleanInputName.length >= 2 ? cleanInputName : activeUser.displayName,
                activeEmail
              ),
              email: activeEmail.slice(0, 160),
              phone: validPhone,
              role: 'student' as const,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            await setDoc(userRef, newDoc);
            const createdSnap = await getDoc(userRef);
            if (createdSnap.exists()) {
              setProfile(createdSnap.data() as UserProfile);
            }
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, profilePath);
        }
      };

      // Serialize any overlapping sync calls so setDoc never races setDoc
      const chained = (syncPromiseRef.current ?? Promise.resolve())
        .catch(() => undefined)
        .then(runSync);
      syncPromiseRef.current = chained;
      try {
        await chained;
      } finally {
        if (syncPromiseRef.current === chained) {
          syncPromiseRef.current = null;
        }
      }
    },
    []
  );

  const checkAdminStatus = useCallback(async (activeUser: User): Promise<boolean> => {
    if (!activeUser.emailVerified) return false;
    if (activeUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      return true;
    }
    try {
      const adminSnap = await getDoc(doc(db, 'admins', activeUser.uid));
      return adminSnap.exists();
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      if (verifyingAdminRef.current) {
        return;
      }

      try {
        const adminFlag = await checkAdminStatus(nextUser);
        if (!auth.currentUser || auth.currentUser.uid !== nextUser.uid) return;
        setIsAdmin(adminFlag);
        await ensureUserProfileDoc(nextUser);
      } catch (err) {
        console.error('Error initializing user session:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, [checkAdminStatus, ensureUserProfileDoc]);

  const signInWithGoogle = useCallback(
    async (
      details?: PendingProfileDetails,
      options?: { requireAdmin?: boolean }
    ): Promise<{ ok: boolean; isAdmin: boolean }> => {
      setSigningIn(true);
      setAuthError(null);
      if (options?.requireAdmin) {
        verifyingAdminRef.current = true;
      }
      try {
        const credential = await signInWithPopup(auth, googleProvider);
        const adminFlag = await checkAdminStatus(credential.user);

        if (options?.requireAdmin && !adminFlag) {
          await firebaseSignOut(auth);
          setUser(null);
          setProfile(null);
          setIsAdmin(false);
          setAuthError(
            'Access denied: This Google account does not have administrator privileges. Please switch to Student / Parent Login.'
          );
          return { ok: false, isAdmin: false };
        }

        await ensureUserProfileDoc(credential.user, details);
        setIsAdmin(adminFlag);
        setAuthReady(true);
        return { ok: true, isAdmin: adminFlag };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to complete sign-in.';
        if (message.includes('popup-closed-by-user') || message.includes('cancelled-popup-request')) {
          setAuthError('Sign-in window was closed before completing login. Please try again.');
        } else if (message.includes('popup-blocked')) {
          setAuthError(
            'Your browser blocked the sign-in popup. Please allow popups for this site.'
          );
        } else {
          setAuthError('Could not sign in with Google right now. Please try again.');
        }
        return { ok: false, isAdmin: false };
      } finally {
        verifyingAdminRef.current = false;
        setSigningIn(false);
      }
    },
    [checkAdminStatus, ensureUserProfileDoc]
  );

  const signOut = useCallback(async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
    setProfile(null);
    setIsAdmin(false);
  }, []);

  const updateProfileDetails = useCallback(async (displayName: string, phone: string) => {
    const activeUser = auth.currentUser;
    if (!activeUser) throw new Error('You must be signed in to update your profile.');

    const trimmedName = displayName.trim().slice(0, 80);
    const trimmedPhone = phone.trim().slice(0, 24);

    if (trimmedName.length < 2) {
      throw new Error('Full name must be at least 2 characters.');
    }
    if (!OPTIONAL_PHONE_REGEX.test(trimmedPhone)) {
      throw new Error(
        'Phone number must be 7–24 digits and may include +, -, spaces, or parentheses.'
      );
    }

    const profilePath = `users/${activeUser.uid}`;
    const userRef = doc(db, 'users', activeUser.uid);

    try {
      await ensureUserProfileDoc(activeUser);
      await updateDoc(userRef, {
        displayName: trimmedName,
        phone: trimmedPhone,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              displayName: trimmedName,
              phone: trimmedPhone,
            }
          : prev
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, profilePath);
    }
  }, [ensureUserProfileDoc]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isAdmin,
        signingIn,
        authError,
        clearAuthError,
        signInWithGoogle,
        signOut,
        updateProfileDetails,
        ensureUserProfileDoc,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
