import React, { useEffect, useState } from 'react';
import {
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
  CheckCircle2,
  ClipboardList,
  Clock,
  LogOut,
  Pencil,
  Plus,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, logFirestoreError, OperationType } from '../firebase';
import type { Assessment, Enrollment, EnrollmentStatus } from '../types/academy';

interface StudentPortalProps {
  onBackHome: () => void;
  onNewEnrollment: () => void;
  onEditEnrollment: (enrollment: Enrollment) => void;
  onNotify: (message: string) => void;
}

type PortalTab = 'enrollments' | 'assessments' | 'profile';

const STATUS_META: Record<
  EnrollmentStatus,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  pending: { label: 'Pending review', colorClass: 'text-amber-700', Icon: Clock },
  approved: { label: 'Approved', colorClass: 'text-emerald-700', Icon: CheckCircle2 },
  waitlisted: { label: 'Waitlisted', colorClass: 'text-indigo-700', Icon: AlertCircle },
  cancelled: { label: 'Cancelled', colorClass: 'text-slate-500', Icon: XCircle },
};

function sortNewestFirst<T extends { createdAt: { toMillis: () => number } | null }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const aMs = a.createdAt ? a.createdAt.toMillis() : 0;
    const bMs = b.createdAt ? b.createdAt.toMillis() : 0;
    return bMs - aMs;
  });
}

function formatDate(enrollment: Enrollment): string {
  if (!enrollment.createdAt) return 'Just now';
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
}: StudentPortalProps) {
  const { user, profile, authReady, signOut, updateProfileDetails } = useAuth();
  const [activeTab, setActiveTab] = useState<PortalTab>('enrollments');
  const [portalError, setPortalError] = useState<string | null>(null);

  const [myEnrollments, setMyEnrollments] = useState<Enrollment[]>([]);
  const [loadingMine, setLoadingMine] = useState(true);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [myAssessments, setMyAssessments] = useState<Assessment[]>([]);
  const [loadingAssessments, setLoadingAssessments] = useState(true);
  const [submittingAssess, setSubmittingAssess] = useState<Assessment | null>(null);
  const [submissionNote, setSubmissionNote] = useState('');

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const uid = user?.uid;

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
        setMyAssessments(sortNewestFirst(rows));
        setLoadingAssessments(false);
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, 'assessments');
        setLoadingAssessments(false);
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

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
    try {
      await updateDoc(doc(db, 'assessments', submittingAssess.id), {
        status: 'submitted',
        studentNote: submissionNote.trim().slice(0, 400),
        updatedAt: serverTimestamp(),
      });
      setSubmittingAssess(null);
      setSubmissionNote('');
      onNotify('Activity marked as submitted for review.');
    } catch (error) {
      logFirestoreError(error, OperationType.UPDATE, `assessments/${submittingAssess.id}`);
      setPortalError('Unable to submit activity. It may have already been graded.');
    } finally {
      setBusyId(null);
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
    <main className="flex-1 bg-slate-50 py-10 lg:py-14">
      <div className="mx-auto max-w-6xl px-6 lg:px-8 space-y-8">
        <div className="flex flex-col gap-5 border-b border-slate-200 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-sky-700 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Home
            </button>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Student Portal
            </h1>
            <p className="text-sm text-slate-600">
              <span className="font-medium text-slate-900">
                {profile?.displayName || user.displayName || 'Student'}
              </span>
              <span aria-hidden="true"> · </span>
              <span>{user.email}</span>
              {profile?.phone && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="font-[family-name:var(--font-mono)] text-xs">
                    {profile.phone}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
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

        <div
          role="tablist"
          aria-label="Student portal sections"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-white p-1 border border-slate-200"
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
                  const statusInfo = STATUS_META[item.status];
                  const StatusIcon = statusInfo.Icon;
                  const canModify = item.status === 'pending';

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
                    </article>
                  );
                })}
              </div>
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
          <section className="max-w-lg rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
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
                  Verified Email
                </label>
                <input
                  id="profile-email"
                  type="email"
                  disabled
                  value={user.email || ''}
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
          </section>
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
    </main>
  );
}
