import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Code2,
  Lock,
  Phone,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ACADEMY_IMAGES, PHONE_REGEX } from '../data/catalog';
import type { TrackType } from '../types/academy';

export type LoginStep = 'choose_track' | 'student_login' | 'admin_login';

export interface LoginCompletionPayload {
  role: 'student' | 'admin';
  track: TrackType;
  name: string;
  phone: string;
  authenticatedWithGoogle: boolean;
}

interface LoginModalProps {
  open: boolean;
  initialStep?: LoginStep;
  initialTrack?: TrackType;
  initialName?: string;
  initialPhone?: string;
  contextMessage?: string | null;
  onClose: () => void;
  onSuccess: (payload: LoginCompletionPayload) => void;
}

export function LoginModal({
  open,
  initialStep = 'choose_track',
  initialTrack = 'software_training',
  initialName = '',
  initialPhone = '',
  contextMessage,
  onClose,
  onSuccess,
}: LoginModalProps) {
  const { signInWithGoogle, signingIn, authError, clearAuthError } = useAuth();
  const [step, setStep] = useState<LoginStep>(initialStep);
  const [selectedTrack, setSelectedTrack] = useState<TrackType>(initialTrack);
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep(initialStep);
    setSelectedTrack(initialTrack);
    setName(initialName);
    setPhone(initialPhone);
    setFormError(null);
    clearAuthError();
  }, [open, initialStep, initialTrack, initialName, initialPhone, clearAuthError]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearAuthError();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, clearAuthError]);

  if (!open) return null;

  const validateFields = (): { cleanName: string; cleanPhone: string } | null => {
    const cleanName = name.trim().slice(0, 80);
    const cleanPhone = phone.trim().slice(0, 24);
    if (cleanName.length < 2) {
      setFormError('Please enter your full name (at least 2 characters).');
      return null;
    }
    if (!PHONE_REGEX.test(cleanPhone)) {
      setFormError('Please enter a valid phone number (7–24 digits).');
      return null;
    }
    setFormError(null);
    return { cleanName, cleanPhone };
  };

  const handleTrackPick = (track: TrackType) => {
    setSelectedTrack(track);
    setFormError(null);
    clearAuthError();
    setStep('student_login');
  };

  const handleNamePhoneSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const valid = validateFields();
    if (!valid) return;
    onSuccess({
      role: 'student',
      track: selectedTrack,
      name: valid.cleanName,
      phone: valid.cleanPhone,
      authenticatedWithGoogle: false,
    });
  };

  const handleStudentGoogleSignIn = async () => {
    setFormError(null);
    const cleanName = name.trim().slice(0, 80);
    const cleanPhone = phone.trim().slice(0, 24);
    if (cleanPhone.length > 0 && !PHONE_REGEX.test(cleanPhone)) {
      setFormError('Please enter a valid phone number (7–24 digits) or clear the field.');
      return;
    }

    const result = await signInWithGoogle({
      displayName: cleanName.length >= 2 ? cleanName : undefined,
      phone: cleanPhone.length >= 7 ? cleanPhone : undefined,
    });
    if (result.ok) {
      onSuccess({
        role: 'student',
        track: selectedTrack,
        name: cleanName,
        phone: cleanPhone,
        authenticatedWithGoogle: true,
      });
    }
  };

  const handleAdminGoogleSignIn = async () => {
    setFormError(null);
    const result = await signInWithGoogle(undefined, { requireAdmin: true });
    if (result.ok && result.isAdmin) {
      onSuccess({
        role: 'admin',
        track: selectedTrack,
        name: '',
        phone: '',
        authenticatedWithGoogle: true,
      });
    }
  };

  const activeError = formError || authError;
  const isSchool = selectedTrack === 'school_tuition';
  const isAdminMode = step === 'admin_login';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          clearAuthError();
          onClose();
        }
      }}
    >
      <div className="my-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xl space-y-6">
        {/* Top bar: role tabs or brand + close button */}
        <div className="flex items-center justify-between gap-3">
          {step === 'choose_track' ? (
            <span className="inline-flex items-center gap-2 font-[family-name:var(--font-display)] text-sm font-bold text-slate-900">
              <img
                src={ACADEMY_IMAGES.logo}
                alt=""
                referrerPolicy="no-referrer"
                className="h-7 w-7 object-contain mix-blend-multiply shrink-0"
              />
              <span>
                Skill <span className="text-sky-600">Blog</span> Academy
              </span>
            </span>
          ) : (
            <div
              role="tablist"
              aria-label="Account access type"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 border border-slate-200"
            >
              <button
                role="tab"
                type="button"
                aria-selected={!isAdminMode}
                onClick={() => {
                  setFormError(null);
                  clearAuthError();
                  setStep('student_login');
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  !isAdminMode
                    ? 'bg-white text-slate-900 font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Student / Parent
              </button>
              <button
                role="tab"
                type="button"
                aria-selected={isAdminMode}
                onClick={() => {
                  setFormError(null);
                  clearAuthError();
                  setStep('admin_login');
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  isAdminMode
                    ? 'bg-indigo-600 text-white font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Administrator
              </button>
            </div>
          )}

          <button
            type="button"
            aria-label="Close dialog"
            onClick={() => {
              clearAuthError();
              onClose();
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Title & Subtitle */}
        <div className="space-y-1.5">
          {step === 'student_login' && (
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                clearAuthError();
                setStep('choose_track');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-sky-700 transition-colors mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {isSchool ? 'School Coaching (1–10)' : 'Software Training'} · Change
            </button>
          )}

          <h2
            id="login-modal-title"
            className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900"
          >
            {step === 'choose_track'
              ? 'What are you looking for?'
              : isAdminMode
                ? 'Administrator Login'
                : 'Student & Parent Login'}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            {step === 'choose_track'
              ? 'Choose a program to continue to login.'
              : isAdminMode
                ? 'Restricted login for academy administrators only.'
                : contextMessage || 'Enter your name and phone number to get started.'}
          </p>
        </div>

        {/* STEP 1: Choose Track */}
        {step === 'choose_track' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => handleTrackPick('school_tuition')}
              className="group w-full text-left rounded-xl border border-slate-200 bg-slate-50/70 p-4 hover:border-emerald-500 hover:bg-emerald-50/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      School Coaching (Classes 1–10)
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      CBSE, ICSE &amp; State Board tuitions
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleTrackPick('software_training')}
              className="group w-full text-left rounded-xl border border-slate-200 bg-slate-50/70 p-4 hover:border-sky-500 hover:bg-sky-50/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-sky-100 text-sky-700 shrink-0">
                    <Code2 className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Software Training</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Python, Java, C++, React, SQL &amp; DSA
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-sky-600 shrink-0" />
              </div>
            </button>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-xs">
              <button
                type="button"
                onClick={onClose}
                className="font-medium text-slate-500 hover:text-slate-900 underline underline-offset-4 decoration-slate-300"
              >
                Browse website
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  clearAuthError();
                  setStep('admin_login');
                }}
                className="inline-flex items-center gap-1.5 font-medium text-indigo-600 hover:text-indigo-800"
              >
                <Lock className="w-3.5 h-3.5" />
                Admin Login
              </button>
            </div>
          </div>
        )}

        {/* STEP 2A: Student / Parent Login */}
        {step === 'student_login' && (
          <form onSubmit={handleNamePhoneSubmit} className="space-y-4">
            {activeError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{activeError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="login-name" className="block text-xs font-medium text-slate-700">
                Full Name *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter student or parent name"
                  className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-phone" className="block text-xs font-medium text-slate-700">
                Phone Number *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-phone"
                  type="tel"
                  required
                  minLength={7}
                  maxLength={24}
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600 font-[family-name:var(--font-mono)]"
                />
              </div>
            </div>

            <button
              type="submit"
              className={`w-full inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition-colors ${
                isSchool
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-sky-600 hover:bg-sky-700'
              }`}
            >
              Continue to {isSchool ? 'School Coaching' : 'Software Training'}
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-slate-200" />
              <span className="mx-3 text-xs text-slate-400">or verify with Google</span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <button
              type="button"
              disabled={signingIn}
              onClick={handleStudentGoogleSignIn}
              className="w-full flex items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4.5 w-4.5 shrink-0">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>{signingIn ? 'Opening Google Sign-In…' : 'Continue with Google'}</span>
            </button>
          </form>
        )}

        {/* STEP 2B: Administrator Login */}
        {step === 'admin_login' && (
          <div className="space-y-4">
            {activeError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{activeError}</span>
              </div>
            )}

            <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 text-xs text-indigo-900 leading-relaxed">
              Sign in with your verified administrator Google account to manage admissions and
              student assessments. Client accounts cannot access this console.
            </div>

            <button
              type="button"
              disabled={signingIn}
              onClick={handleAdminGoogleSignIn}
              className="w-full flex items-center justify-center gap-2.5 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                {signingIn ? 'Verifying Administrator…' : 'Sign in as Administrator (Google)'}
              </span>
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
          <ShieldCheck
            className={`w-4 h-4 shrink-0 ${
              isAdminMode ? 'text-indigo-600' : 'text-emerald-600'
            }`}
          />
          <span>Private and secured with Firebase.</span>
        </div>
      </div>
    </div>
  );
}
