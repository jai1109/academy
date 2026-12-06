import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  logFirestoreError,
  OperationType,
} from '../firebase';
import { BOOTSTRAPPED_ADMIN_EMAIL, OPTIONAL_PHONE_REGEX } from '../data/catalog';
import { clearGoogleMeetAccessToken } from '../utils/googleMeetApi';
import { getFriendlyPhoneAuthError } from '../utils/phoneAuth';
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
  sendPhoneOtp: (
    e164Phone: string,
    recaptchaContainer: HTMLElement
  ) => Promise<{ ok: boolean; error?: string }>;
  verifyPhoneOtp: (
    otpCode: string,
    details?: PendingProfileDetails
  ) => Promise<{ ok: boolean; error?: string }>;
  resetPhoneOtp: () => void;
  signOut: () => Promise<void>;
  updateProfileDetails: (displayName: string, phone: string) => Promise<void>;
  ensureUserProfileDoc: (targetUser?: User, details?: PendingProfileDetails) => Promise<void>;
  refreshAdminStatus: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function sanitizeName(raw: string | null | undefined, email: string | null | undefined): string {
  const base = (raw || email?.split('@')[0] || 'Student').trim().slice(0, 80);
  return base.length >= 2 ? base : 'Student';
}

function getAuthErrorCode(err: unknown): string {
  return typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code?: unknown }).code ?? '')
    : '';
}

function isPopupCancellation(err: unknown): boolean {
  const code = getAuthErrorCode(err);
  const message = err instanceof Error ? err.message : '';
  return (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    message.includes('popup-closed-by-user') ||
    message.includes('cancelled-popup-request')
  );
}

function getFriendlyAuthError(err: unknown): string {
  const code = getAuthErrorCode(err);
  const message = err instanceof Error ? err.message : '';

  if (isPopupCancellation(err)) {
    return 'Sign-in window was closed before completing login. Please try again.';
  }
  if (code === 'auth/popup-blocked' || message.includes('popup-blocked')) {
    return 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'auth/unauthorized-domain' || message.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Google Sign-In is not authorized on "${host}". Please open the app from its authorized URL or add this host in Firebase Console → Authentication → Authorized domains.`;
  }
  if (code === 'auth/operation-not-allowed' || message.includes('operation-not-allowed')) {
    return 'Google Sign-In is currently disabled in Firebase Authentication settings.';
  }
  if (code === 'auth/network-request-failed' || message.includes('network-request-failed')) {
    return 'Network error while contacting Google Sign-In. Check your connection and try again.';
  }
  if (
    code === 'auth/web-storage-unsupported' ||
    message.includes('web-storage-unsupported') ||
    message.includes('missing initial state')
  ) {
    return 'Browser storage or cookies are blocked in this frame. Please allow cookies or open the app in a new tab.';
  }
  if (code) {
    return `Could not sign in with Google (${code.replace('auth/', '')}). Please try again.`;
  }
  return 'Could not sign in with Google right now. Please try again.';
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
  // Prevent overlapping Google sign-in popups from rapid double-clicks
  const popupInFlightRef = useRef(false);
  // Active Firebase Phone OTP verification state (in-memory only)
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const phoneConfirmationRef = useRef<ConfirmationResult | null>(null);

  const ensureUserProfileDoc = useCallback(
    async (targetUser?: User, details?: PendingProfileDetails): Promise<void> => {
      const activeUser = targetUser ?? auth.currentUser;
      if (!activeUser) return;

      const activeEmail = activeUser.email?.trim() || '';
      const activePhone = activeUser.phoneNumber?.trim() || '';
      const hasVerifiedIdentity = Boolean(
        (activeEmail && activeUser.emailVerified) || activePhone.length >= 7
      );
      if (!hasVerifiedIdentity) return;

      const runSync = async () => {
        // Bail out if user signed out (e.g., rejected non-admin attempt) before this queued sync ran
        if (!auth.currentUser || auth.currentUser.uid !== activeUser.uid) return;

        const cleanInputName = details?.displayName?.trim().slice(0, 80) || '';
        const cleanInputPhone = details?.phone?.trim().slice(0, 24) || activePhone.slice(0, 24);
        const validPhone = OPTIONAL_PHONE_REGEX.test(cleanInputPhone) ? cleanInputPhone : '';

        const profilePath = `users/${activeUser.uid}`;
        const userRef = doc(db, 'users', activeUser.uid);

        const syncOnce = async () => {
          const snap = await getDoc(userRef);
          if (snap.exists()) {
            const existing = snap.data() as UserProfile;
            const nextName = cleanInputName.length >= 2 ? cleanInputName : existing.displayName;
            const nextPhone = validPhone.length >= 7 ? validPhone : existing.phone;

            if (
              existing.role === 'student' &&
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
          } else {
            const newDoc = {
              uid: activeUser.uid,
              displayName: sanitizeName(
                cleanInputName.length >= 2 ? cleanInputName : activeUser.displayName,
                activeEmail || null
              ),
              email: activeEmail.slice(0, 160),
              phone: activePhone ? activePhone.slice(0, 24) : validPhone,
              role: 'student' as const,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            await setDoc(userRef, newDoc);
            const createdSnap = await getDoc(userRef);
            if (createdSnap.exists()) {
              setProfile(createdSnap.data() as UserProfile);
            } else {
              setProfile({
                ...newDoc,
                createdAt: null,
                updatedAt: null,
              });
            }
          }
        };

        try {
          await syncOnce();
        } catch (firstError) {
          // Retry once after refreshing the Firebase ID token in case auth just completed
          try {
            await activeUser.getIdToken(true);
            if (!auth.currentUser || auth.currentUser.uid !== activeUser.uid) return;
            await syncOnce();
          } catch (retryError) {
            logFirestoreError(retryError ?? firstError, OperationType.WRITE, profilePath);
            throw retryError;
          }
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
    const lowerEmail = activeUser.email?.trim().toLowerCase() ?? '';
    if (!lowerEmail) return false;

    // 1. Check /settings/admin_config (primary admin, or non-existent => bootstrapped admin)
    try {
      const cfgSnap = await getDoc(doc(db, 'settings', 'admin_config'));
      if (cfgSnap.exists()) {
        const primary = String(cfgSnap.data()?.primaryAdminEmail ?? '').toLowerCase();
        if (primary === lowerEmail) return true;
      } else if (lowerEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
        return true;
      }
    } catch {
      // Permission denied means user is not current primary admin or delegated admin via config
    }

    // 2. Check /admin_emails/{lowerEmail} (delegated co-administrators)
    try {
      const emailSnap = await getDoc(doc(db, 'admin_emails', lowerEmail));
      if (emailSnap.exists()) return true;
    } catch {
      // Ignore permission denied
    }

    // 3. Check /admins/{uid} (read-only allowlist)
    try {
      const adminSnap = await getDoc(doc(db, 'admins', activeUser.uid));
      return adminSnap.exists();
    } catch {
      return false;
    }
  }, []);

  const refreshAdminStatus = useCallback(async (): Promise<boolean> => {
    const activeUser = auth.currentUser;
    if (!activeUser) {
      setIsAdmin(false);
      return false;
    }
    const flag = await checkAdminStatus(activeUser);
    setIsAdmin(flag);
    return flag;
  }, [checkAdminStatus]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        clearGoogleMeetAccessToken();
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
      if (popupInFlightRef.current) {
        return { ok: false, isAdmin: false };
      }
      popupInFlightRef.current = true;
      setSigningIn(true);
      setAuthError(null);
      if (options?.requireAdmin) {
        verifyingAdminRef.current = true;
      }
      try {
        let signedInUser: User;
        try {
          const credential = await signInWithPopup(auth, googleProvider);
          signedInUser = credential.user;
        } catch (authErr) {
          if (!isPopupCancellation(authErr)) {
            console.error('Google Sign-In error:', authErr);
          }
          setAuthError(getFriendlyAuthError(authErr));
          return { ok: false, isAdmin: false };
        }

        const adminFlag = await checkAdminStatus(signedInUser);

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

        setUser(signedInUser);
        setIsAdmin(adminFlag);
        setAuthReady(true);

        // Do not reject a successful Google sign-in if the Firestore profile sync fails transiently
        try {
          await ensureUserProfileDoc(signedInUser, details);
        } catch (profileErr) {
          console.warn('Signed in with Google, but profile sync will retry later:', profileErr);
          setProfile((prev) =>
            prev ?? {
              uid: signedInUser.uid,
              displayName: sanitizeName(
                details?.displayName?.trim() || signedInUser.displayName,
                signedInUser.email
              ),
              email: (signedInUser.email ?? '').slice(0, 160),
              phone:
                details?.phone && OPTIONAL_PHONE_REGEX.test(details.phone.trim())
                  ? details.phone.trim().slice(0, 24)
                  : '',
              role: 'student',
              createdAt: null,
              updatedAt: null,
            }
          );
        }

        return { ok: true, isAdmin: adminFlag };
      } finally {
        popupInFlightRef.current = false;
        verifyingAdminRef.current = false;
        setSigningIn(false);
      }
    },
    [checkAdminStatus, ensureUserProfileDoc]
  );

  const clearRecaptcha = useCallback(() => {
    if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {
        // Ignore if widget was already removed from DOM
      }
      recaptchaVerifierRef.current = null;
    }
  }, []);

  const resetPhoneOtp = useCallback(() => {
    phoneConfirmationRef.current = null;
    clearRecaptcha();
  }, [clearRecaptcha]);

  const sendPhoneOtp = useCallback(
    async (
      e164Phone: string,
      recaptchaContainer: HTMLElement
    ): Promise<{ ok: boolean; error?: string }> => {
      setSigningIn(true);
      setAuthError(null);
      clearRecaptcha();
      recaptchaContainer.innerHTML = '';

      try {
        auth.useDeviceLanguage();
        const verifier = new RecaptchaVerifier(auth, recaptchaContainer, {
          size: 'invisible',
          'expired-callback': () => {
            clearRecaptcha();
          },
        });
        recaptchaVerifierRef.current = verifier;
        await verifier.render();
        const confirmation = await signInWithPhoneNumber(auth, e164Phone, verifier);
        phoneConfirmationRef.current = confirmation;
        return { ok: true };
      } catch (err) {
        clearRecaptcha();
        phoneConfirmationRef.current = null;
        const friendly = getFriendlyPhoneAuthError(err);
        setAuthError(friendly);
        return { ok: false, error: friendly };
      } finally {
        setSigningIn(false);
      }
    },
    [clearRecaptcha]
  );

  const verifyPhoneOtp = useCallback(
    async (
      otpCode: string,
      details?: PendingProfileDetails
    ): Promise<{ ok: boolean; error?: string }> => {
      const confirmation = phoneConfirmationRef.current;
      if (!confirmation) {
        const msg = 'Your OTP session expired. Please request a new verification code.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      const cleanCode = otpCode.replace(/\D/g, '');
      if (cleanCode.length !== 6) {
        const msg = 'Please enter the 6-digit OTP sent to your phone.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      setSigningIn(true);
      setAuthError(null);
      try {
        const credential = await confirmation.confirm(cleanCode);
        const signedInUser = credential.user;
        const cleanName = details?.displayName?.trim().slice(0, 80) || '';
        if (cleanName.length >= 2 && !signedInUser.displayName) {
          try {
            await updateProfile(signedInUser, { displayName: cleanName });
          } catch {
            // Non-blocking
          }
        }

        phoneConfirmationRef.current = null;
        clearRecaptcha();
        setUser(signedInUser);
        setIsAdmin(false);
        setAuthReady(true);

        try {
          await ensureUserProfileDoc(signedInUser, {
            displayName: cleanName.length >= 2 ? cleanName : undefined,
            phone: signedInUser.phoneNumber || details?.phone,
          });
        } catch (profileErr) {
          console.warn('Signed in with Phone OTP, profile sync will retry:', profileErr);
          setProfile((prev) =>
            prev ?? {
              uid: signedInUser.uid,
              displayName: sanitizeName(cleanName || signedInUser.displayName, null),
              email: (signedInUser.email ?? '').slice(0, 160),
              phone: (signedInUser.phoneNumber ?? details?.phone ?? '').slice(0, 24),
              role: 'student',
              createdAt: null,
              updatedAt: null,
            }
          );
        }

        return { ok: true };
      } catch (err) {
        const friendly = getFriendlyPhoneAuthError(err);
        setAuthError(friendly);
        return { ok: false, error: friendly };
      } finally {
        setSigningIn(false);
      }
    },
    [clearRecaptcha, ensureUserProfileDoc]
  );

  const signOut = useCallback(async () => {
    setAuthError(null);
    resetPhoneOtp();
    clearGoogleMeetAccessToken();
    await firebaseSignOut(auth);
    setProfile(null);
    setIsAdmin(false);
  }, [resetPhoneOtp]);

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
        sendPhoneOtp,
        verifyPhoneOtp,
        resetPhoneOtp,
        signOut,
        updateProfileDetails,
        ensureUserProfileDoc,
        refreshAdminStatus,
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
