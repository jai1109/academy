/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar, type ActivePage } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { SoftwareSection } from './components/SoftwareSection';
import { TuitionSection } from './components/TuitionSection';
import { MentorsSection } from './components/MentorsSection';
import { Footer } from './components/Footer';
import {
  LoginModal,
  type LoginCompletionPayload,
  type LoginStep,
} from './components/LoginModal';
import { EnrollmentModal } from './components/EnrollmentModal';
import { StudentPortal } from './components/StudentPortal';
import { AdminPortal } from './components/AdminPortal';
import { WelcomePage } from './components/WelcomePage';
import { ACADEMY_IMAGES } from './data/catalog';
import type { Enrollment, EnrollmentPrefill, TrackType } from './types/academy';

interface GuestSession {
  name: string;
  phone: string;
  track: TrackType;
}

function AcademyShell() {
  const { user, authReady, isAdmin } = useAuth();
  const [activePage, setActivePage] = useState<ActivePage>('welcome');
  const [studentPortalView, setStudentPortalView] = useState<'dashboard' | 'profile_hub'>(
    'dashboard'
  );
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginStep, setLoginStep] = useState<LoginStep>('choose_track');
  const [preferredTrack, setPreferredTrack] = useState<TrackType>('software_training');
  const [loginMessage, setLoginMessage] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<
    'student_portal' | 'admin_portal' | 'enroll' | 'browse'
  >('browse');
  const [guestSession, setGuestSession] = useState<GuestSession | null>(null);

  const [enrollOpen, setEnrollOpen] = useState(false);
  const [enrollPrefill, setEnrollPrefill] = useState<EnrollmentPrefill | null>(null);
  const [editingEnrollment, setEditingEnrollment] = useState<Enrollment | null>(null);

  const [toast, setToast] = useState<string | null>(null);

  const guestContact = useMemo(
    () => (guestSession ? { name: guestSession.name, phone: guestSession.phone } : null),
    [guestSession]
  );

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Dedicated Welcome Page serves as the initial entry experience (no auto-modal overlay)

  // Protect admin_portal route if session changes to non-admin
  useEffect(() => {
    if (activePage === 'admin_portal' && authReady && (!user || !isAdmin)) {
      setActivePage('home');
    }
  }, [activePage, authReady, user, isAdmin]);

  const openWelcome = useCallback(() => {
    setActivePage('welcome');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateHome = useCallback((hash?: string) => {
    setActivePage('home');
    if (!hash || hash === '#top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const target = document.querySelector(hash);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });
  }, []);

  const handleWelcomeSelectTrack = useCallback(
    (track: TrackType) => {
      setPreferredTrack(track);
      navigateHome(track === 'school_tuition' ? '#tuitions' : '#programming');
    },
    [navigateHome]
  );

  const openLogin = useCallback(
    (
      message?: string,
      afterLogin: 'student_portal' | 'admin_portal' | 'enroll' | 'browse' = 'student_portal',
      step: LoginStep = 'student_login'
    ) => {
      setLoginStep(step);
      setLoginMessage(message ?? null);
      setPendingAction(afterLogin);
      setLoginOpen(true);
    },
    []
  );

  const openStudentPortal = useCallback(() => {
    if (!user) {
      openLogin(
        'Sign in with Phone OTP or Google to view your saved enrollments and assessments.',
        'student_portal',
        'student_login'
      );
      return;
    }
    setActivePage('student_portal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [user, openLogin]);

  const openAdminPortal = useCallback(() => {
    if (!user || !isAdmin) {
      openLogin(undefined, 'admin_portal', 'admin_login');
      return;
    }
    setActivePage('admin_portal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [user, isAdmin, openLogin]);

  const openEnrollModal = useCallback((prefill?: EnrollmentPrefill) => {
    setEditingEnrollment(null);
    setEnrollPrefill(prefill ?? null);
    setEnrollOpen(true);
  }, []);

  const handleEditEnrollment = useCallback((enrollment: Enrollment) => {
    setEnrollPrefill(null);
    setEditingEnrollment(enrollment);
    setEnrollOpen(true);
  }, []);

  const handleLoginSuccess = useCallback(
    (payload: LoginCompletionPayload) => {
      setLoginOpen(false);
      setLoginMessage(null);
      setPreferredTrack(payload.track);

      if (payload.role === 'admin' && payload.authenticatedWithGoogle) {
        setActivePage('admin_portal');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        notify('Signed in to Administrator Console.');
        setPendingAction('browse');
        return;
      }

      if (payload.name && payload.phone) {
        setGuestSession({
          name: payload.name,
          phone: payload.phone,
          track: payload.track,
        });
      }

      if (payload.authenticatedWithGoogle || payload.authenticatedWithPhone) {
        if (pendingAction === 'enroll') {
          setEnrollOpen(true);
        } else if (pendingAction === 'student_portal') {
          setActivePage('student_portal');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          navigateHome(payload.track === 'school_tuition' ? '#tuitions' : '#programming');
        }
        notify('Signed in and connected to your Student Portal.');
      } else {
        const targetHash = payload.track === 'school_tuition' ? '#tuitions' : '#programming';
        navigateHome(targetHash);
        const first = payload.name.split(/\s+/)[0] || 'there';
        const trackLabel =
          payload.track === 'school_tuition'
            ? 'School Coaching (Classes 1–10)'
            : 'Software Training';
        notify(`Welcome, ${first}! Showing ${trackLabel}.`);
      }

      setPendingAction('browse');
    },
    [pendingAction, navigateHome, notify]
  );

  const handleEnrollmentSubmitted = useCallback(
    (message: string) => {
      setEnrollOpen(false);
      setEditingEnrollment(null);
      setEnrollPrefill(null);
      setActivePage('student_portal');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      notify(message);
    },
    [notify]
  );

  return (
    <div className="relative isolate min-h-screen bg-transparent text-slate-900 flex flex-col">
      {/* Fixed blurred ambient background: distinct imagery for Home/Welcome, Student Dashboard, and Profile & Activity */}
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none"
      >
        <img
          src={
            activePage === 'student_portal' && user
              ? studentPortalView === 'profile_hub'
                ? ACADEMY_IMAGES.studentPortalBg
                : ACADEMY_IMAGES.studentDashboardBg
              : ACADEMY_IMAGES.ambientBg
          }
          alt=""
          referrerPolicy="no-referrer"
          className={`h-full w-full object-cover object-center scale-105 transition-opacity duration-300 ${
            activePage === 'student_portal' && user
              ? 'blur-[8px] opacity-92'
              : 'blur-[6px] opacity-90'
          }`}
        />
        <div
          className={`absolute inset-0 bg-gradient-to-b ${
            activePage === 'student_portal' && user
              ? studentPortalView === 'profile_hub'
                ? 'from-sky-50/62 via-white/54 to-emerald-50/58'
                : 'from-slate-100/58 via-white/52 to-amber-50/50'
              : 'from-white/58 via-white/48 to-slate-100/60'
          }`}
        />
      </div>

      {activePage === 'welcome' ? (
        <WelcomePage
          onSelectTrack={handleWelcomeSelectTrack}
          onExploreHome={() => navigateHome('#top')}
          onOpenStudentLogin={() => openLogin(undefined, 'student_portal', 'student_login')}
          onOpenAdminLogin={() => openLogin(undefined, 'admin_portal', 'admin_login')}
          onOpenStudentPortal={openStudentPortal}
          onOpenAdminPortal={openAdminPortal}
        />
      ) : (
        <>
          <Navbar
            activePage={activePage}
            guestName={guestSession?.name ?? null}
            onOpenWelcome={openWelcome}
            onNavigateHome={navigateHome}
            onOpenStudentPortal={openStudentPortal}
            onOpenAdminPortal={openAdminPortal}
            onOpenLogin={() => openLogin(undefined, 'student_portal', 'choose_track')}
            onOpenEnroll={() => openEnrollModal()}
          />

          {activePage === 'admin_portal' && user && isAdmin ? (
            <AdminPortal onBackHome={() => navigateHome('#top')} onNotify={notify} />
          ) : activePage === 'student_portal' && user ? (
            <StudentPortal
              onBackHome={() => navigateHome('#top')}
              onNewEnrollment={() => openEnrollModal()}
              onEditEnrollment={handleEditEnrollment}
              onNotify={notify}
              onViewChange={setStudentPortalView}
            />
          ) : (
            <main className="flex-1">
          <HeroSection
            onEnrollClick={() => openEnrollModal()}
            onExploreProgramming={() => navigateHome('#programming')}
          />
          <SoftwareSection onSelectCourse={(prefill) => openEnrollModal(prefill)} />
          <TuitionSection onSelectTuition={(prefill) => openEnrollModal(prefill)} />
          <MentorsSection onEnrollClick={() => openEnrollModal()} />
        </main>
      )}

          <Footer
            onNavigateHome={navigateHome}
            onOpenEnroll={() => openEnrollModal()}
            onOpenLogin={() => openLogin(undefined, 'student_portal', 'student_login')}
            onOpenAdminLogin={() => openLogin(undefined, 'admin_portal', 'admin_login')}
          />
        </>
      )}

      <LoginModal
        open={loginOpen}
        initialStep={loginStep}
        initialTrack={preferredTrack}
        initialName={guestSession?.name ?? ''}
        initialPhone={guestSession?.phone ?? ''}
        contextMessage={loginMessage}
        onClose={() => {
          setLoginOpen(false);
          setPendingAction('browse');
        }}
        onSuccess={handleLoginSuccess}
      />

      <EnrollmentModal
        open={enrollOpen}
        prefill={enrollPrefill}
        editingEnrollment={editingEnrollment}
        guestContact={guestContact}
        onClose={() => {
          setEnrollOpen(false);
          setEditingEnrollment(null);
        }}
        onSubmitted={handleEnrollmentSubmitted}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm text-slate-900 shadow-lg max-w-md"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="leading-snug">{toast}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-800 ml-1 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AcademyShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
