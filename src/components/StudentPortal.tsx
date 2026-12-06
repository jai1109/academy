import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Pencil,
  Plus,
  Send,
  User,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, logFirestoreError, OperationType } from '../firebase';
import { BATCH_SLOTS, LEARNING_MODES } from '../data/catalog';
import {
  formatTime12h,
  getDemoJoinState,
  getScheduledTimeJoinState,
} from '../utils/demoMeet';
import { PortalNoticeModal, type PortalPopupNotice } from './PortalNoticeModal';
import { StudentDashboardSummary } from './StudentDashboardSummary';
import type {
  Assessment,
  AssessmentStatus,
  BatchSlot,
  DemoRequest,
  DemoRequestStatus,
  Enrollment,
  EnrollmentStatus,
  LearningMode,
  MockInterview,
  MockInterviewStatus,
} from '../types/academy';

interface StudentPortalProps {
  onBackHome: () => void;
  onNewEnrollment: () => void;
  onEditEnrollment: (enrollment: Enrollment) => void;
  onNotify: (message: string) => void;
  onViewChange?: (view: 'dashboard' | 'profile_hub') => void;
}

type PortalTab = 'enrollments' | 'demos' | 'mocks' | 'assessments' | 'profile';

const STATUS_META: Record<
  EnrollmentStatus,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  pending: { label: 'Pending review', colorClass: 'text-amber-700', Icon: Clock },
  approved: { label: 'Approved', colorClass: 'text-emerald-700', Icon: CheckCircle2 },
  waitlisted: { label: 'Waitlisted', colorClass: 'text-indigo-700', Icon: AlertCircle },
  cancelled: { label: 'Cancelled', colorClass: 'text-slate-500', Icon: XCircle },
};

const DEMO_STATUS_META: Record<
  DemoRequestStatus,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  requested: { label: 'Requested', colorClass: 'text-amber-700', Icon: Clock },
  scheduled: { label: 'Scheduled', colorClass: 'text-emerald-700', Icon: CheckCircle2 },
  completed: { label: 'Completed', colorClass: 'text-sky-700', Icon: CheckCircle2 },
  cancelled: { label: 'Cancelled', colorClass: 'text-slate-500', Icon: XCircle },
};

function defaultDemoDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function sortNewestFirst<T extends { createdAt: { toMillis: () => number } | null | undefined }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const aMs = typeof a.createdAt?.toMillis === 'function' ? a.createdAt.toMillis() : Date.now();
    const bMs = typeof b.createdAt?.toMillis === 'function' ? b.createdAt.toMillis() : Date.now();
    return bMs - aMs;
  });
}

function formatDate(enrollment: Enrollment): string {
  if (!enrollment.createdAt || typeof enrollment.createdAt.toDate !== 'function') return 'Just now';
  return enrollment.createdAt.toDate().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function StudentPortal({
  onBackHome,
  onNewEnrollment,
  onEditEnrollment,
  onNotify,
  onViewChange,
}: StudentPortalProps) {
  const { user, profile, authReady, signOut, updateProfileDetails } = useAuth();
  const [portalView, setPortalView] = useState<'dashboard' | 'profile_hub'>('dashboard');
  const [activeTab, setActiveTab] = useState<PortalTab>('enrollments');
  const [portalError, setPortalError] = useState<string | null>(null);

  useEffect(() => {
    onViewChange?.(portalView);
  }, [portalView, onViewChange]);

  const openProfileSection = (tab: PortalTab = 'enrollments') => {
    setActiveTab(tab);
    setPortalView('profile_hub');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const [myEnrollments, setMyEnrollments] = useState<Enrollment[]>([]);
  const [loadingMine, setLoadingMine] = useState(true);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [myAssessments, setMyAssessments] = useState<Assessment[]>([]);
  const [loadingAssessments, setLoadingAssessments] = useState(true);
  const [submittingAssess, setSubmittingAssess] = useState<Assessment | null>(null);
  const [submissionNote, setSubmissionNote] = useState('');

  const [myDemoRequests, setMyDemoRequests] = useState<DemoRequest[]>([]);
  const [loadingDemos, setLoadingDemos] = useState(true);
  const [myMockInterviews, setMyMockInterviews] = useState<MockInterview[]>([]);
  const [loadingMocks, setLoadingMocks] = useState(true);
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoEnrollmentId, setDemoEnrollmentId] = useState('');
  const [demoDate, setDemoDate] = useState(defaultDemoDate());
  const [demoSlot, setDemoSlot] = useState<BatchSlot>('Evening (6:00–8:00 PM)');
  const [demoMode, setDemoMode] = useState<LearningMode>('Live Online');
  const [demoTopicNote, setDemoTopicNote] = useState('');
  const [demoFormError, setDemoFormError] = useState<string | null>(null);
  const [savingDemo, setSavingDemo] = useState(false);
  const [confirmCancelDemoId, setConfirmCancelDemoId] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [popupNotices, setPopupNotices] = useState<PortalPopupNotice[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const seenAssessRef = useRef<Record<string, AssessmentStatus>>({});
  const seenDemosRef = useRef<Record<string, DemoRequestStatus>>({});
  const seenMocksRef = useRef<Record<string, MockInterviewStatus>>({});
  const seenLoadedRef = useRef(false);

  const uid = user?.uid;

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!uid) {
      seenAssessRef.current = {};
      seenDemosRef.current = {};
      seenMocksRef.current = {};
      seenLoadedRef.current = false;
      return;
    }
    try {
      const rawAssess = window.localStorage.getItem(`bytebridge_student_seen_${uid}`);
      seenAssessRef.current = rawAssess
        ? (JSON.parse(rawAssess) as Record<string, AssessmentStatus>)
        : {};
    } catch {
      seenAssessRef.current = {};
    }
    try {
      const rawDemos = window.localStorage.getItem(`bytebridge_student_seen_demos_${uid}`);
      seenDemosRef.current = rawDemos
        ? (JSON.parse(rawDemos) as Record<string, DemoRequestStatus>)
        : {};
    } catch {
      seenDemosRef.current = {};
    }
    try {
      const rawMocks = window.localStorage.getItem(`bytebridge_student_seen_mocks_${uid}`);
      seenMocksRef.current = rawMocks
        ? (JSON.parse(rawMocks) as Record<string, MockInterviewStatus>)
        : {};
    } catch {
      seenMocksRef.current = {};
    }
    seenLoadedRef.current = true;
  }, [uid]);

  const persistSeenAssess = (map: Record<string, AssessmentStatus>) => {
    if (!uid) return;
    seenAssessRef.current = map;
    try {
      window.localStorage.setItem(`bytebridge_student_seen_${uid}`, JSON.stringify(map));
    } catch {
      // Ignore storage quota errors
    }
  };

  const persistSeenDemos = (map: Record<string, DemoRequestStatus>) => {
    if (!uid) return;
    seenDemosRef.current = map;
    try {
      window.localStorage.setItem(`bytebridge_student_seen_demos_${uid}`, JSON.stringify(map));
    } catch {
      // Ignore storage quota errors
    }
  };

  const persistSeenMocks = (map: Record<string, MockInterviewStatus>) => {
    if (!uid) return;
    seenMocksRef.current = map;
    try {
      window.localStorage.setItem(`bytebridge_student_seen_mocks_${uid}`, JSON.stringify(map));
    } catch {
      // Ignore storage quota errors
    }
  };

  const enqueuePopupNotices = (incoming: PortalPopupNotice[]) => {
    if (incoming.length === 0) return;
    setPopupNotices((prev) => {
      const existingIds = new Set(prev.map((n) => n.id));
      const unique = incoming.filter((n) => !existingIds.has(n.id));
      return unique.length > 0 ? [...prev, ...unique] : prev;
    });
  };

  useEffect(() => {
    setDisplayName(profile?.displayName || user?.displayName || '');
    setPhone(profile?.phone || '');
  }, [profile, user]);

  useEffect(() => {
    if (!authReady || !uid) return;
    setLoadingMine(true);
    const q = query(
      collection(db, 'enrollments'),
      where('userId', '==', uid),
      limit(50)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rows: Enrollment[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Enrollment, 'id'>),
        }));
        setMyEnrollments(sortNewestFirst(rows));
        setLoadingMine(false);
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, 'enrollments');
        setPortalError('Unable to load your enrollment records right now.');
        setLoadingMine(false);
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !uid) return;
    setLoadingAssessments(true);
    const q = query(
      collection(db, 'assessments'),
      where('studentUserId', '==', uid),
      limit(50)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rows: Assessment[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Assessment, 'id'>),
        }));
        const sorted = sortNewestFirst(rows);
        setMyAssessments(sorted);
        setLoadingAssessments(false);

        if (seenLoadedRef.current) {
          const prevMap = { ...seenAssessRef.current };
          const newlyNotified: PortalPopupNotice[] = [];
          for (const row of sorted) {
            const prevStatus = prevMap[row.id];
            if (row.status === 'graded' && prevStatus !== 'graded') {
              newlyNotified.push({
                id: `${row.id}-graded`,
                kind: 'graded',
                heading: 'Assessment Graded!',
                title: row.title,
                subtitle: `${row.programTitle} · ${row.activityType}`,
                scoreText: `${row.score} / ${row.maxScore}`,
                detail: row.remarks
                  ? `Mentor feedback: ${row.remarks}`
                  : 'Your mentor has finalized your grade.',
              });
            } else if (row.status === 'submitted' && prevStatus !== 'submitted') {
              newlyNotified.push({
                id: `${row.id}-submitted`,
                kind: 'submitted',
                heading: 'Assessment Submitted!',
                title: row.title,
                subtitle: `${row.programTitle} · ${row.activityType}`,
                detail: row.studentNote
                  ? `Your note: ${row.studentNote}`
                  : 'Sent to the administrator for review and grading.',
              });
            }
            prevMap[row.id] = row.status;
          }
          persistSeenAssess(prevMap);
          enqueuePopupNotices(newlyNotified);
        }
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, 'assessments');
        setLoadingAssessments(false);
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !uid) return;
    setLoadingDemos(true);
    const q = query(
      collection(db, 'demo_requests'),
      where('studentUserId', '==', uid),
      limit(50)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rows: DemoRequest[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DemoRequest, 'id'>),
        }));
        const sorted = sortNewestFirst(rows);
        setMyDemoRequests(sorted);
        setLoadingDemos(false);

        if (seenLoadedRef.current) {
          const prevMap = { ...seenDemosRef.current };
          const newlyNotified: PortalPopupNotice[] = [];
          for (const row of sorted) {
            const prevStatus = prevMap[row.id];
            if (row.status === 'scheduled' && prevStatus !== 'scheduled') {
              newlyNotified.push({
                id: `${row.id}-scheduled`,
                kind: 'demo_scheduled',
                heading: 'Demo Class Scheduled!',
                title: row.programTitle,
                subtitle: `${row.preferredDate} · ${row.preferredTimeSlot} · ${row.learningMode}`,
                meetLink: row.meetingLink || undefined,
                detail: row.adminNote
                  ? `Academy note: ${row.adminNote}`
                  : 'Your demo class has been confirmed. Join the Google Meet link when it is time.',
              });
            }
            prevMap[row.id] = row.status;
          }
          persistSeenDemos(prevMap);
          enqueuePopupNotices(newlyNotified);
        }
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, 'demo_requests');
        setLoadingDemos(false);
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !uid) return;
    setLoadingMocks(true);
    const q = query(
      collection(db, 'mock_interviews'),
      where('studentUserId', '==', uid),
      limit(50)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rows: MockInterview[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MockInterview, 'id'>),
        }));
        const sorted = [...rows].sort((a, b) =>
          `${a.scheduledDate}T${a.scheduledTime}`.localeCompare(
            `${b.scheduledDate}T${b.scheduledTime}`
          )
        );
        setMyMockInterviews(sorted);
        setLoadingMocks(false);

        if (seenLoadedRef.current) {
          const prevMap = { ...seenMocksRef.current };
          const newlyNotified: PortalPopupNotice[] = [];
          for (const row of sorted) {
            const prevStatus = prevMap[row.id];
            if (row.status === 'scheduled' && prevStatus !== 'scheduled') {
              newlyNotified.push({
                id: `${row.id}-mock-scheduled`,
                kind: 'mock_scheduled',
                heading: 'Mock Interview Scheduled!',
                title: row.title,
                subtitle: `${row.roundType} · ${row.scheduledDate} at ${formatTime12h(row.scheduledTime)} (${row.durationMinutes}m)`,
                meetLink: row.meetingLink,
                detail: row.notes
                  ? `Mentor (${row.interviewerName}): ${row.notes}`
                  : `Interviewer: ${row.interviewerName}. Join via Google Meet when it is time.`,
              });
            }
            prevMap[row.id] = row.status;
          }
          persistSeenMocks(prevMap);
          enqueuePopupNotices(newlyNotified);
        }
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, 'mock_interviews');
        setLoadingMocks(false);
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  const approvedEnrollments = useMemo(
    () => myEnrollments.filter((e) => e.status === 'approved'),
    [myEnrollments]
  );

  const openDemoRequestModal = (enrollment?: Enrollment) => {
    const target = enrollment ?? approvedEnrollments[0];
    if (!target) return;
    setDemoEnrollmentId(target.id);
    setDemoDate(defaultDemoDate());
    setDemoSlot(target.preferredBatch);
    setDemoMode(target.learningMode);
    setDemoTopicNote('');
    setDemoFormError(null);
    setDemoModalOpen(true);
  };

  const handleSubmitDemoRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setDemoFormError(null);
    if (!user) return;

    const chosen = approvedEnrollments.find((enr) => enr.id === demoEnrollmentId);
    if (!chosen) {
      setDemoFormError('Please choose an approved enrollment to request a demo class.');
      return;
    }
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(demoDate)) {
      setDemoFormError('Please select a valid preferred date.');
      return;
    }

    setSavingDemo(true);
    try {
      await addDoc(collection(db, 'demo_requests'), {
        studentUserId: user.uid,
        enrollmentId: chosen.id,
        studentName: chosen.studentName.slice(0, 80),
        contactPhone: chosen.contactPhone.slice(0, 24),
        contactEmail: (chosen.contactEmail || user.email || '').slice(0, 160),
        programTitle: chosen.programTitle.slice(0, 120),
        trackType: chosen.trackType,
        preferredDate: demoDate,
        preferredTimeSlot: demoSlot,
        learningMode: demoMode,
        topicNote: demoTopicNote.trim().slice(0, 400),
        status: 'requested',
        adminNote: '',
        meetingLink: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setDemoModalOpen(false);
      openProfileSection('demos');
      onNotify(`Demo class requested for ${chosen.programTitle}.`);
    } catch (error) {
      logFirestoreError(error, OperationType.CREATE, 'demo_requests');
      setDemoFormError(
        'Could not submit demo request. Please confirm your enrollment is still approved and retry.'
      );
    } finally {
      setSavingDemo(false);
    }
  };

  const handleCancelDemoRequest = async (requestId: string) => {
    setBusyId(requestId);
    setPortalError(null);
    try {
      await updateDoc(doc(db, 'demo_requests', requestId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      setConfirmCancelDemoId(null);
      onNotify('Demo class request cancelled.');
    } catch (error) {
      logFirestoreError(error, OperationType.UPDATE, `demo_requests/${requestId}`);
      setPortalError('Unable to cancel this demo request. It may already be scheduled.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelEnrollment = async (enrollmentId: string) => {
    setBusyId(enrollmentId);
    setPortalError(null);
    const path = `enrollments/${enrollmentId}`;
    try {
      await updateDoc(doc(db, 'enrollments', enrollmentId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      setConfirmCancelId(null);
      onNotify('Enrollment cancelled.');
    } catch (error) {
      logFirestoreError(error, OperationType.UPDATE, path);
      setPortalError('Could not cancel this enrollment. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submittingAssess) return;
    setBusyId(submittingAssess.id);
    setPortalError(null);
    const submittedItem = submittingAssess;
    const cleanNote = submissionNote.trim().slice(0, 400);
    try {
      await updateDoc(doc(db, 'assessments', submittedItem.id), {
        status: 'submitted',
        studentNote: cleanNote,
        updatedAt: serverTimestamp(),
      });
      persistSeenAssess({ ...seenAssessRef.current, [submittedItem.id]: 'submitted' });
      setSubmittingAssess(null);
      setSubmissionNote('');
      enqueuePopupNotices([
        {
          id: `${submittedItem.id}-submitted`,
          kind: 'submitted',
          heading: 'Assessment Submitted!',
          title: submittedItem.title,
          subtitle: `${submittedItem.programTitle} · ${submittedItem.activityType}`,
          detail: cleanNote
            ? `Your note: ${cleanNote}`
            : 'Sent to the administrator for review and grading.',
        },
      ]);
      onNotify('Activity marked as submitted for review.');
    } catch (error) {
      logFirestoreError(error, OperationType.UPDATE, `assessments/${submittedItem.id}`);
      setPortalError('Unable to submit activity. It may have already been graded.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyMeetLink = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      onNotify('Google Meet link copied to clipboard.');
    } catch {
      onNotify('Could not copy link automatically. You can select and copy it directly.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setSavingProfile(true);
    try {
      await updateProfileDetails(displayName, phone);
      onNotify('Profile saved.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  if (!user) return null;

  return (
    <main className="flex-1 bg-transparent py-8 lg:py-10">
      <div className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 space-y-7">
        <div className="flex flex-col gap-5 border-b border-slate-200 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <button
              type="button"
              onClick={
                portalView === 'profile_hub'
                  ? () => {
                      setPortalView('dashboard');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  : onBackHome
              }
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-sky-700 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {portalView === 'profile_hub' ? 'Back to Dashboard' : 'Back to Home'}
            </button>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {portalView === 'profile_hub' ? 'My Profile & Activity' : 'Student Portal'}
            </h1>
            <p className="text-sm text-slate-600">
              <span className="font-medium text-slate-900">
                {profile?.displayName || user.displayName || 'Student'}
              </span>
              {user.email && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{user.email}</span>
                </>
              )}
              {(profile?.phone || user.phoneNumber) && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="font-[family-name:var(--font-mono)] text-xs">
                    {profile?.phone || user.phoneNumber}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {portalView === 'dashboard' ? (
              <button
                type="button"
                onClick={() => openProfileSection(activeTab)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-sky-200 bg-white text-sm font-semibold text-sky-700 hover:bg-sky-50 hover:border-sky-300 transition-colors whitespace-nowrap"
              >
                <User className="w-4 h-4" />
                Profile
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPortalView('dashboard');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <LayoutDashboard className="w-4 h-4 text-sky-600" />
                Dashboard
              </button>
            )}
            <button
              type="button"
              onClick={onNewEnrollment}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              New Enrollment
            </button>
            <button
              type="button"
              onClick={async () => {
                await signOut();
                onBackHome();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>

        {portalError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{portalError}</span>
            </div>
            <button
              type="button"
              onClick={() => setPortalError(null)}
              className="text-rose-600 hover:text-rose-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {portalView === 'dashboard' ? (
          <StudentDashboardSummary
            enrollments={myEnrollments}
            assessments={myAssessments}
            demoRequests={myDemoRequests}
            mockInterviews={myMockInterviews}
            nowMs={nowMs}
            loading={loadingMine && loadingAssessments && loadingDemos && loadingMocks}
            onSelectTab={(tab) => openProfileSection(tab)}
          />
        ) : (
          <div className="space-y-6">
            <div
              role="tablist"
              aria-label="Student portal sections"
              className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-white/85 backdrop-blur-md p-1 border border-white/70 shadow-xs"
            >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'enrollments'}
            onClick={() => setActiveTab('enrollments')}
            className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'enrollments'
                ? 'bg-sky-600 text-white font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            My Enrollments ({myEnrollments.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'demos'}
            onClick={() => setActiveTab('demos')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'demos'
                ? 'bg-emerald-600 text-white font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            Demo Classes ({myDemoRequests.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'mocks'}
            onClick={() => setActiveTab('mocks')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'mocks'
                ? 'bg-indigo-600 text-white font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            Mock Interviews ({myMockInterviews.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'assessments'}
            onClick={() => setActiveTab('assessments')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'assessments'
                ? 'bg-sky-600 text-white font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Assessments ({myAssessments.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'profile'}
            onClick={() => setActiveTab('profile')}
            className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'profile'
                ? 'bg-sky-600 text-white font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Profile
          </button>
        </div>

        {/* Enrollments Tab */}
        {activeTab === 'enrollments' && (
          <section>
            {loadingMine ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Loading your enrollment records…
              </div>
            ) : myEnrollments.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-3">
                <h2 className="text-lg font-semibold text-slate-900">No enrollments yet</h2>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  Submit an enrollment for any programming track or Class 1–10 tuition batch and
                  track it here.
                </p>
                <button
                  type="button"
                  onClick={onNewEnrollment}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700"
                >
                  <Plus className="w-4 h-4" />
                  Submit First Enrollment
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {myEnrollments.map((item) => {
                  const statusInfo = STATUS_META[item.status] ?? STATUS_META.pending;
                  const StatusIcon = statusInfo.Icon;
                  const canModify = item.status === 'pending';
                  const isApproved = item.status === 'approved';
                  const activeDemo = myDemoRequests.find(
                    (d) =>
                      d.enrollmentId === item.id &&
                      (d.status === 'requested' || d.status === 'scheduled')
                  );

                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-slate-500">
                            {item.trackType === 'software_training'
                              ? 'Software Training'
                              : 'School Tuition'}
                            <span aria-hidden="true"> · </span>
                            {formatDate(item)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${statusInfo.colorClass}`}
                          >
                            <StatusIcon className="w-3.5 h-3.5" />
                            {statusInfo.label}
                          </span>
                        </div>

                        <h3 className="text-lg font-semibold text-slate-900">
                          {item.programTitle}
                        </h3>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-1.5 gap-x-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                          <div>
                            <span className="text-slate-400">Student: </span>
                            <span className="text-slate-900 font-medium">{item.studentName}</span>
                          </div>
                          {item.guardianName && (
                            <div>
                              <span className="text-slate-400">Guardian: </span>
                              <span className="text-slate-800">{item.guardianName}</span>
                            </div>
                          )}
                          <div>
                            <span className="text-slate-400">Batch: </span>
                            <span className="text-slate-800">{item.preferredBatch}</span>
                          </div>
                          <div>
                            <span className="text-slate-400">Mode: </span>
                            <span className="text-slate-800">{item.learningMode}</span>
                          </div>
                          <div className="sm:col-span-2">
                            <span className="text-slate-400">
                              {item.trackType === 'software_training' ? 'Modules: ' : 'Subjects: '}
                            </span>
                            <span className="text-slate-700">{item.subjects.join(' · ')}</span>
                          </div>
                          {item.notes && (
                            <div className="sm:col-span-2 pt-1">
                              <span className="text-slate-400">Notes: </span>
                              <span className="text-slate-700">{item.notes}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {canModify && (
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
                          {confirmCancelId === item.id ? (
                            <div className="flex items-center justify-between gap-3 w-full text-xs">
                              <span className="text-rose-700 font-medium">
                                Cancel this application?
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900"
                                >
                                  Keep
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() => void handleCancelEnrollment(item.id)}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 disabled:opacity-50"
                                >
                                  {busyId === item.id ? 'Cancelling…' : 'Confirm'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditEnrollment(item)}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:text-sky-900"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit Details
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(item.id)}
                                className="text-xs font-medium text-slate-500 hover:text-rose-600"
                              >
                                Cancel Application
                              </button>
                            </>
                          )}
                        </div>
                      )}
                      {isApproved && (
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-emerald-100 bg-emerald-50/50 -mx-6 -mb-6 mt-1 px-6 py-3.5 rounded-b-2xl">
                          {activeDemo ? (
                            <>
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                                <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                Demo {activeDemo.status === 'scheduled' ? 'scheduled' : 'requested'}{' '}
                                · {activeDemo.preferredDate}
                              </span>
                              <div className="flex items-center gap-3">
                                {activeDemo.status === 'scheduled' &&
                                  activeDemo.meetingLink &&
                                  getDemoJoinState(
                                    activeDemo.preferredDate,
                                    activeDemo.preferredTimeSlot,
                                    nowMs
                                  ).canJoinNow && (
                                    <a
                                      href={activeDemo.meetingLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                                    >
                                      <Video className="w-3.5 h-3.5" />
                                      Join Meet
                                    </a>
                                  )}
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('demos')}
                                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-900"
                                >
                                  View Demo
                                </button>
                              </div>
                            </>
                          ) : (
                            <>
                              <span className="text-xs text-emerald-800">
                                Enrollment approved — demo class unlocked.
                              </span>
                              <button
                                type="button"
                                onClick={() => openDemoRequestModal(item)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors whitespace-nowrap"
                              >
                                <Video className="w-3.5 h-3.5" />
                                Request Demo Class
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Demo Classes Tab */}
        {activeTab === 'demos' && (
          <section className="space-y-6">
            {approvedEnrollments.length > 0 ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-900">
                    Request a Free Demo Class
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    You have {approvedEnrollments.length} approved{' '}
                    {approvedEnrollments.length === 1 ? 'enrollment' : 'enrollments'}. Pick a
                    preferred date and slot and our team will confirm your session.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openDemoRequestModal()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <Video className="w-4 h-4" />
                  Request Demo Class
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-3">
                <Video className="w-8 h-8 text-slate-300 mx-auto" />
                <h2 className="text-lg font-semibold text-slate-900">
                  Demo class requests unlock after approval
                </h2>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  Once an administrator approves your enrollment application, you can book a demo
                  class with your preferred date, timing, and learning mode right here.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('enrollments')}
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    View My Enrollments
                  </button>
                  {myEnrollments.length === 0 && (
                    <button
                      type="button"
                      onClick={onNewEnrollment}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 text-white text-xs sm:text-sm font-semibold hover:bg-sky-700"
                    >
                      <Plus className="w-4 h-4" />
                      Enroll Now
                    </button>
                  )}
                </div>
              </div>
            )}

            {loadingDemos ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Loading your demo class requests…
              </div>
            ) : myDemoRequests.length === 0 ? (
              approvedEnrollments.length > 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  No demo classes requested yet. Use the button above to book your first session.
                </div>
              ) : null
            ) : (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {myDemoRequests.map((demo) => {
                  const meta = DEMO_STATUS_META[demo.status] ?? DEMO_STATUS_META.requested;
                  const DemoIcon = meta.Icon;
                  const canCancel = demo.status === 'requested';

                  return (
                    <article
                      key={demo.id}
                      className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-slate-500">
                            {demo.trackType === 'software_training'
                              ? 'Software Training'
                              : 'School Tuition'}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${meta.colorClass}`}
                          >
                            <DemoIcon className="w-3.5 h-3.5" />
                            {meta.label}
                          </span>
                        </div>

                        <h3 className="text-base font-semibold text-slate-900">
                          {demo.programTitle}
                        </h3>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-1.5 gap-x-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                          <div>
                            <span className="text-slate-400">Preferred Date: </span>
                            <span className="font-[family-name:var(--font-mono)] text-slate-900 font-medium">
                              {demo.preferredDate}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400">Mode: </span>
                            <span className="text-slate-800">{demo.learningMode}</span>
                          </div>
                          <div className="sm:col-span-2">
                            <span className="text-slate-400">Time Slot: </span>
                            <span className="text-slate-800">{demo.preferredTimeSlot}</span>
                          </div>
                          {demo.topicNote && (
                            <div className="sm:col-span-2 pt-1">
                              <span className="text-slate-400">Your note: </span>
                              <span className="text-slate-700">{demo.topicNote}</span>
                            </div>
                          )}
                          {demo.adminNote && (
                            <div className="sm:col-span-2 mt-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-900">
                              <span className="font-semibold">Academy update: </span>
                              <span>{demo.adminNote}</span>
                            </div>
                          )}
                          {demo.status === 'scheduled' && demo.meetingLink && (() => {
                            const joinState = getDemoJoinState(
                              demo.preferredDate,
                              demo.preferredTimeSlot,
                              nowMs
                            );
                            return (
                              <div className="sm:col-span-2 mt-2 rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-sky-900 inline-flex items-center gap-1.5">
                                    <Video className="w-3.5 h-3.5 text-sky-600" />
                                    Google Meet Link
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyMeetLink(demo.meetingLink!)}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-900"
                                  >
                                    <Copy className="w-3 h-3" />
                                    Copy
                                  </button>
                                </div>
                                <p className="font-[family-name:var(--font-mono)] text-[11px] text-slate-700 break-all">
                                  {demo.meetingLink}
                                </p>
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                  <span
                                    className={`text-[11px] font-medium ${
                                      joinState.phase === 'live'
                                        ? 'text-emerald-700'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {joinState.label}
                                  </span>
                                  {joinState.canJoinNow ? (
                                    <a
                                      href={demo.meetingLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                      Join Google Meet
                                    </a>
                                  ) : joinState.phase === 'upcoming' ? (
                                    <button
                                      type="button"
                                      disabled
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-200 text-slate-500 text-xs font-medium cursor-not-allowed"
                                    >
                                      <Clock className="w-3.5 h-3.5" />
                                      Join Meet (Not time yet)
                                    </button>
                                  ) : (
                                    <a
                                      href={demo.meetingLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline"
                                    >
                                      Open Meet Link
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      </div>

                      {canCancel && (
                        <div className="flex items-center justify-end border-t border-slate-100 pt-3.5 text-xs">
                          {confirmCancelDemoId === demo.id ? (
                            <div className="flex items-center justify-between gap-3 w-full">
                              <span className="text-rose-700 font-medium">
                                Cancel this demo request?
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelDemoId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900"
                                >
                                  Keep
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === demo.id}
                                  onClick={() => void handleCancelDemoRequest(demo.id)}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 disabled:opacity-50"
                                >
                                  {busyId === demo.id ? 'Cancelling…' : 'Confirm'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelDemoId(demo.id)}
                              className="font-medium text-slate-500 hover:text-rose-600"
                            >
                              Cancel Request
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Mock Interviews Tab */}
        {activeTab === 'mocks' && (
          <section className="space-y-6">
            {loadingMocks ? (
              <div className="rounded-2xl border border-slate-200 bg-white/90 backdrop-blur-md p-10 text-center text-sm text-slate-500">
                Loading your mock interviews…
              </div>
            ) : myMockInterviews.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white/90 backdrop-blur-md p-10 text-center space-y-3">
                <CalendarClock className="w-8 h-8 text-slate-300 mx-auto" />
                <h2 className="text-lg font-semibold text-slate-900">
                  No mock interviews scheduled yet
                </h2>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  When an administrator schedules a 1-on-1 Google Meet mock interview for you, it
                  will appear right here with your time slot and join link.
                </p>
              </div>
            ) : (
              (() => {
                const today = todayIsoDate();
                const upcoming = myMockInterviews.filter(
                  (m) => m.status === 'scheduled' && m.scheduledDate >= today
                );
                const pastOrOther = myMockInterviews.filter(
                  (m) => !(m.status === 'scheduled' && m.scheduledDate >= today)
                );

                const renderCard = (mock: MockInterview) => {
                  const joinState = getScheduledTimeJoinState(
                    mock.scheduledDate,
                    mock.scheduledTime,
                    mock.durationMinutes,
                    nowMs
                  );
                  const statusTone =
                    mock.status === 'scheduled'
                      ? 'text-indigo-700'
                      : mock.status === 'completed'
                        ? 'text-emerald-700'
                        : 'text-slate-500';
                  return (
                    <article
                      key={mock.id}
                      className="rounded-2xl border border-slate-200 bg-white/95 backdrop-blur-md p-6 flex flex-col justify-between gap-4 shadow-xs"
                    >
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-indigo-700">{mock.roundType}</span>
                          <span className={`font-semibold capitalize ${statusTone}`}>
                            {mock.status}
                          </span>
                        </div>

                        <div>
                          <h3 className="text-base font-semibold text-slate-900">{mock.title}</h3>
                          <p className="text-xs text-slate-500 mt-0.5">{mock.programTitle}</p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-1.5 gap-x-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                          <div>
                            <span className="text-slate-400">Date: </span>
                            <span className="font-[family-name:var(--font-mono)] text-slate-900 font-medium">
                              {mock.scheduledDate}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400">Time: </span>
                            <span className="text-slate-900 font-medium">
                              {formatTime12h(mock.scheduledTime)} ({mock.durationMinutes} min)
                            </span>
                          </div>
                          <div className="sm:col-span-2">
                            <span className="text-slate-400">Interviewer: </span>
                            <span className="text-slate-800 font-medium">
                              {mock.interviewerName}
                            </span>
                          </div>
                          {mock.notes && (
                            <div className="sm:col-span-2 mt-1 rounded-lg border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-indigo-950">
                              <span className="font-semibold">Prep notes: </span>
                              <span>{mock.notes}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {mock.status === 'scheduled' && mock.meetingLink && (
                        <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-sky-900 inline-flex items-center gap-1.5">
                              <Video className="w-3.5 h-3.5 text-sky-600" />
                              Google Meet Link
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyMeetLink(mock.meetingLink)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-900"
                            >
                              <Copy className="w-3 h-3" />
                              Copy
                            </button>
                          </div>
                          <p className="font-[family-name:var(--font-mono)] text-[11px] text-slate-700 break-all">
                            {mock.meetingLink}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <span
                              className={`text-[11px] font-medium ${
                                joinState.phase === 'live'
                                  ? 'text-emerald-700'
                                  : 'text-slate-500'
                              }`}
                            >
                              {joinState.label}
                            </span>
                            {joinState.canJoinNow ? (
                              <a
                                href={mock.meetingLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Join Google Meet
                              </a>
                            ) : (
                              <a
                                href={mock.meetingLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-white text-sky-700 text-xs font-semibold hover:bg-sky-50 transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Open Meet Link
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                    </article>
                  );
                };

                return (
                  <div className="space-y-6">
                    <div className="space-y-3">
                      <h2 className="text-base font-semibold text-slate-900">
                        Upcoming Mock Interviews ({upcoming.length})
                      </h2>
                      {upcoming.length === 0 ? (
                        <div className="rounded-2xl border border-slate-200 bg-white/85 p-6 text-sm text-slate-500">
                          No upcoming mock interviews scheduled right now.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                          {upcoming.map(renderCard)}
                        </div>
                      )}
                    </div>

                    {pastOrOther.length > 0 && (
                      <div className="space-y-3">
                        <h2 className="text-sm font-semibold text-slate-600">
                          Past &amp; Completed Interviews ({pastOrOther.length})
                        </h2>
                        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                          {pastOrOther.map(renderCard)}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </section>
        )}

        {/* Assessments Tab */}
        {activeTab === 'assessments' && (
          <section>
            {loadingAssessments ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Loading your assessments…
              </div>
            ) : myAssessments.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-2">
                <h2 className="text-lg font-semibold text-slate-900">
                  No assessments assigned yet
                </h2>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  Quizzes, mock exams, lab tasks, and grades assigned by your instructor will
                  appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {myAssessments.map((item) => {
                  const canSubmit =
                    item.status === 'assigned' || item.status === 'in_progress';
                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-slate-500">
                            {item.activityType} · Due {item.dueDate}
                          </span>
                          <span
                            className={`font-semibold ${
                              item.status === 'graded'
                                ? 'text-emerald-700'
                                : item.status === 'submitted'
                                  ? 'text-amber-700'
                                  : 'text-sky-700'
                            }`}
                          >
                            {item.status === 'graded'
                              ? 'Graded'
                              : item.status === 'submitted'
                                ? 'Submitted'
                                : item.status === 'in_progress'
                                  ? 'In progress'
                                  : 'Assigned'}
                          </span>
                        </div>

                        <div className="flex items-baseline justify-between gap-4">
                          <div>
                            <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                            <p className="text-xs text-slate-500 mt-0.5">{item.programTitle}</p>
                          </div>
                          {item.status === 'graded' && (
                            <span className="font-[family-name:var(--font-mono)] text-base font-bold text-emerald-700 tabular-nums shrink-0">
                              {item.score} / {item.maxScore}
                            </span>
                          )}
                        </div>

                        {item.remarks && (
                          <p className="border-t border-slate-100 pt-3 text-xs text-slate-600 leading-relaxed">
                            <span className="text-slate-400">Mentor feedback: </span>
                            {item.remarks}
                          </p>
                        )}

                        {item.studentNote && (
                          <p className="text-xs text-sky-800 leading-relaxed">
                            <span className="text-slate-400">Your note: </span>
                            {item.studentNote}
                          </p>
                        )}
                      </div>

                      {canSubmit && (
                        <div className="border-t border-slate-100 pt-3.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSubmittingAssess(item);
                              setSubmissionNote(item.studentNote);
                            }}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-50 border border-sky-200 text-xs font-semibold text-sky-700 hover:bg-sky-600 hover:text-white transition-colors"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Mark as Submitted
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Profile Tab */}
        {activeTab === 'profile' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 rounded-2xl border border-white/75 bg-white/88 backdrop-blur-md p-6 sm:p-8 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900">Account Profile</h2>
              <p className="text-xs text-slate-500 mt-1">
                Used to pre-fill future enrollment applications.
              </p>

              <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
                {profileError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{profileError}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="profile-email" className="block text-xs font-medium text-slate-700">
                    {user.email ? 'Verified Email' : 'Verified Sign-In Phone'}
                  </label>
                  <input
                    id="profile-email"
                    type="text"
                    disabled
                    value={user.email || user.phoneNumber || ''}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500 cursor-not-allowed"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="profile-name" className="block text-xs font-medium text-slate-700">
                    Full Name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="profile-phone" className="block text-xs font-medium text-slate-700">
                    Phone Number (optional)
                  </label>
                  <input
                    id="profile-phone"
                    type="tel"
                    maxLength={24}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none font-[family-name:var(--font-mono)]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2.5 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 disabled:opacity-50 transition-colors"
                >
                  {savingProfile ? 'Saving…' : 'Save Profile'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-6 rounded-2xl border border-white/75 bg-white/85 backdrop-blur-md p-6 sm:p-8 shadow-sm space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Academy Snapshot</h2>
                <p className="text-xs text-slate-500 mt-1">
                  {user.email ? 'Signed in with Google' : 'Signed in with Phone OTP'} · Live
                  summary of your account records.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-slate-200/80 pt-5">
                <div>
                  <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-slate-900 tabular-nums">
                    {myEnrollments.length}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">Total Enrollments</p>
                </div>
                <div>
                  <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-emerald-700 tabular-nums">
                    {myEnrollments.filter((e) => e.status === 'approved').length}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">Approved Batches</p>
                </div>
                <div>
                  <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-indigo-700 tabular-nums">
                    {myMockInterviews.length}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">Mock Interviews</p>
                </div>
                <div>
                  <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-sky-700 tabular-nums">
                    {myAssessments.length}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">Assessments Assigned</p>
                </div>
              </div>

              <div className="border-t border-slate-200/80 pt-5 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Quick Navigation
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('enrollments')}
                    className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800 hover:border-sky-300 hover:text-sky-700 transition-colors"
                  >
                    My Enrollments →
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('assessments')}
                    className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800 hover:border-sky-300 hover:text-sky-700 transition-colors"
                  >
                    Assessments →
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('mocks')}
                    className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800 hover:border-indigo-300 hover:text-indigo-700 transition-colors"
                  >
                    Mock Interviews →
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('demos')}
                    className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800 hover:border-emerald-300 hover:text-emerald-700 transition-colors"
                  >
                    Demo Classes →
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-200/80 pt-4 text-xs text-slate-500 space-y-1">
                <p className="font-medium text-slate-700">Need help with batches or fees?</p>
                <p>Mon – Sat · 7:00 AM to 8:30 PM IST · softwaretrainings11@gmail.com</p>
              </div>
            </div>
          </section>
        )}
          </div>
        )}
      </div>

      {submittingAssess && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSubmittingAssess(null);
          }}
        >
          <form
            onSubmit={handleSubmitAssessment}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Submit Activity</h2>
              <button
                type="button"
                onClick={() => setSubmittingAssess(null)}
                className="text-slate-400 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">{submittingAssess.title}</p>
            <div className="space-y-1.5">
              <label htmlFor="sub-note" className="block text-xs font-medium text-slate-700">
                Submission Note or Link (optional)
              </label>
              <textarea
                id="sub-note"
                rows={3}
                maxLength={400}
                value={submissionNote}
                onChange={(e) => setSubmissionNote(e.target.value)}
                placeholder="Paste a link, summary, or note for your mentor…"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none resize-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubmittingAssess(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === submittingAssess.id}
                className="px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 disabled:opacity-50"
              >
                {busyId === submittingAssess.id ? 'Submitting…' : 'Confirm Submit'}
              </button>
            </div>
          </form>
        </div>
      )}
      {demoModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDemoModalOpen(false);
          }}
        >
          <form
            onSubmit={handleSubmitDemoRequest}
            className="my-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="demo-modal-title" className="text-lg font-bold text-slate-900">
                  Request Demo Class
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Available for your admin-approved enrollments.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close demo class dialog"
                onClick={() => setDemoModalOpen(false)}
                className="text-slate-400 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {demoFormError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{demoFormError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="demo-enrollment" className="block text-xs font-medium text-slate-700">
                Approved Enrollment *
              </label>
              <select
                id="demo-enrollment"
                required
                value={demoEnrollmentId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setDemoEnrollmentId(nextId);
                  const found = approvedEnrollments.find((enr) => enr.id === nextId);
                  if (found) {
                    setDemoSlot(found.preferredBatch);
                    setDemoMode(found.learningMode);
                  }
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              >
                {approvedEnrollments.map((enr) => (
                  <option key={enr.id} value={enr.id}>
                    {enr.programTitle} ({enr.studentName})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="demo-date" className="block text-xs font-medium text-slate-700">
                  Preferred Date *
                </label>
                <input
                  id="demo-date"
                  type="date"
                  required
                  min={todayIsoDate()}
                  value={demoDate}
                  onChange={(e) => setDemoDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-[family-name:var(--font-mono)] focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="demo-mode" className="block text-xs font-medium text-slate-700">
                  Session Mode
                </label>
                <select
                  id="demo-mode"
                  value={demoMode}
                  onChange={(e) => setDemoMode(e.target.value as LearningMode)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  {LEARNING_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="demo-slot" className="block text-xs font-medium text-slate-700">
                Preferred Time Slot
              </label>
              <select
                id="demo-slot"
                value={demoSlot}
                onChange={(e) => setDemoSlot(e.target.value as BatchSlot)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              >
                {BATCH_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="demo-topic" className="font-medium text-slate-700">
                  Topics or Questions (optional)
                </label>
                <span className="text-slate-400 tabular-nums">{demoTopicNote.length}/400</span>
              </div>
              <textarea
                id="demo-topic"
                rows={3}
                maxLength={400}
                value={demoTopicNote}
                onChange={(e) => setDemoTopicNote(e.target.value)}
                placeholder="Any specific chapter, language topic, or questions for the demo session…"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setDemoModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingDemo}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                {savingDemo ? 'Submitting…' : 'Submit Demo Request'}
              </button>
            </div>
          </form>
        </div>
      )}
      <PortalNoticeModal
        notices={popupNotices}
        onDismissCurrent={() => setPopupNotices((prev) => prev.slice(1))}
        onDismissAll={() => setPopupNotices([])}
        onViewAssessments={() => openProfileSection('assessments')}
        onViewDemos={() => openProfileSection('demos')}
        onViewMocks={() => openProfileSection('mocks')}
      />
    </main>
  );
}
