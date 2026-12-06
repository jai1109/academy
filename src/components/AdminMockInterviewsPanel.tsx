import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  CalendarClock,
  CheckCircle2,
  Copy,
  ExternalLink,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { db, logFirestoreError, OperationType } from '../firebase';
import {
  formatTime12h,
  getScheduledTimeJoinState,
  isValidGoogleMeetLink,
  normalizeGoogleMeetLink,
} from '../utils/demoMeet';
import { createRealGoogleMeetSpace } from '../utils/googleMeetApi';
import type {
  Enrollment,
  MockInterview,
  MockInterviewRound,
  MockInterviewStatus,
} from '../types/academy';

interface AdminMockInterviewsPanelProps {
  adminUid: string;
  adminEmail?: string | null;
  enrollments: Enrollment[];
  mockInterviews: MockInterview[];
  loading: boolean;
  nowMs: number;
  onNotify: (message: string) => void;
  onError: (message: string | null) => void;
}

const ROUND_TYPES: MockInterviewRound[] = [
  'Technical Coding',
  'DSA & Problem Solving',
  'System & Project Review',
  'QA / Automation',
  'HR & Behavioral',
];

const DURATIONS = [30, 45, 60, 90, 120] as const;

function defaultInterviewDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function AdminMockInterviewsPanel({
  adminUid,
  adminEmail,
  enrollments,
  mockInterviews,
  loading,
  nowMs,
  onNotify,
  onError,
}: AdminMockInterviewsPanelProps) {
  const activeEnrollments = useMemo(
    () => enrollments.filter((e) => e.status !== 'cancelled'),
    [enrollments]
  );

  // Inline scheduler / editor form state
  const [editingRow, setEditingRow] = useState<MockInterview | null>(null);
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState('');
  const [title, setTitle] = useState('Mock Technical Interview — Round 1');
  const [roundType, setRoundType] = useState<MockInterviewRound>('Technical Coding');
  const [interviewerName, setInterviewerName] = useState('Raghavendra Nair');
  const [scheduledDate, setScheduledDate] = useState(defaultInterviewDate());
  const [scheduledTime, setScheduledTime] = useState('18:30');
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [meetingLink, setMeetingLink] = useState('');
  const [notes, setNotes] = useState('');
  const [statusDraft, setStatusDraft] = useState<MockInterviewStatus>('scheduled');
  const [formError, setFormError] = useState<string | null>(null);
  const [creatingMeet, setCreatingMeet] = useState(false);
  const [saving, setSaving] = useState(false);

  // Filter / list state
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | MockInterviewStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedEnrollmentId && activeEnrollments.length > 0) {
      setSelectedEnrollmentId(activeEnrollments[0].id);
    }
  }, [activeEnrollments, selectedEnrollmentId]);

  const counts = useMemo(() => {
    return mockInterviews.reduce(
      (acc, m) => {
        acc.total += 1;
        acc[m.status] += 1;
        return acc;
      },
      { total: 0, scheduled: 0, completed: 0, cancelled: 0 }
    );
  }, [mockInterviews]);

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return mockInterviews
      .filter((row) => {
        if (statusFilter !== 'all' && row.status !== statusFilter) return false;
        if (!term) return true;
        return (
          row.studentName.toLowerCase().includes(term) ||
          row.title.toLowerCase().includes(term) ||
          row.programTitle.toLowerCase().includes(term) ||
          row.roundType.toLowerCase().includes(term) ||
          row.interviewerName.toLowerCase().includes(term)
        );
      })
      .sort((a, b) => {
        const aKey = `${a.scheduledDate}T${a.scheduledTime}`;
        const bKey = `${b.scheduledDate}T${b.scheduledTime}`;
        return bKey.localeCompare(aKey);
      });
  }, [mockInterviews, searchTerm, statusFilter]);

  const resetForm = () => {
    setEditingRow(null);
    setTitle('Mock Technical Interview — Round 1');
    setRoundType('Technical Coding');
    setInterviewerName('Raghavendra Nair');
    setScheduledDate(defaultInterviewDate());
    setScheduledTime('18:30');
    setDurationMinutes(45);
    setMeetingLink('');
    setNotes('');
    setStatusDraft('scheduled');
    setFormError(null);
  };

  const startEdit = (row: MockInterview) => {
    setEditingRow(row);
    setSelectedEnrollmentId(row.enrollmentId);
    setTitle(row.title);
    setRoundType(row.roundType);
    setInterviewerName(row.interviewerName);
    setScheduledDate(row.scheduledDate);
    setScheduledTime(row.scheduledTime);
    setDurationMinutes(row.durationMinutes);
    setMeetingLink(row.meetingLink);
    setNotes(row.notes);
    setStatusDraft(row.status);
    setFormError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreateRealMeet = async () => {
    setFormError(null);
    onError(null);
    setCreatingMeet(true);
    try {
      const space = await createRealGoogleMeetSpace(adminEmail);
      setMeetingLink(space.meetingUri);
      onNotify(
        'Real Google Meet room created. Open the link as host to start the meeting and admit students.'
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not create a Google Meet room right now. Please try again.';
      setFormError(message);
    } finally {
      setCreatingMeet(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    onError(null);

    const cleanTitle = title.trim().slice(0, 120);
    const cleanInterviewer = interviewerName.trim().slice(0, 80);
    const cleanNotes = notes.trim().slice(0, 500);
    const parsedDuration = Math.round(Number(durationMinutes));
    let cleanMeetLink = normalizeGoogleMeetLink(meetingLink);

    if (cleanTitle.length < 2) {
      setFormError('Enter an interview title (at least 2 characters).');
      return;
    }
    if (cleanInterviewer.length < 2) {
      setFormError('Enter the interviewer or mentor name.');
      return;
    }
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(scheduledDate)) {
      setFormError('Select a valid interview date.');
      return;
    }
    if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(scheduledTime)) {
      setFormError('Select a valid interview start time.');
      return;
    }
    if (!Number.isFinite(parsedDuration) || parsedDuration < 15 || parsedDuration > 180) {
      setFormError('Duration must be between 15 and 180 minutes.');
      return;
    }

    if (!cleanMeetLink) {
      setCreatingMeet(true);
      try {
        const space = await createRealGoogleMeetSpace(adminEmail);
        cleanMeetLink = normalizeGoogleMeetLink(space.meetingUri);
        setMeetingLink(cleanMeetLink);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Could not create a Google Meet room. Try clicking Create Real Meet or paste a link from meet.google.com/new.';
        setFormError(message);
        setCreatingMeet(false);
        return;
      } finally {
        setCreatingMeet(false);
      }
    }

    if (cleanMeetLink.length < 25 || !isValidGoogleMeetLink(cleanMeetLink)) {
      setFormError(
        'Google Meet link must start with https://meet.google.com/ followed by letters, numbers, or hyphens.'
      );
      return;
    }

    setSaving(true);
    try {
      if (editingRow) {
        await updateDoc(doc(db, 'mock_interviews', editingRow.id), {
          title: cleanTitle,
          roundType,
          interviewerName: cleanInterviewer,
          scheduledDate,
          scheduledTime,
          durationMinutes: parsedDuration,
          meetingLink: cleanMeetLink,
          notes: cleanNotes,
          status: statusDraft,
          updatedAt: serverTimestamp(),
        });
        onNotify(`Mock interview updated for ${editingRow.studentName}.`);
        resetForm();
      } else {
        const chosen = activeEnrollments.find((enr) => enr.id === selectedEnrollmentId);
        if (!chosen) {
          setFormError('Please select an enrolled student.');
          setSaving(false);
          return;
        }
        await addDoc(collection(db, 'mock_interviews'), {
          studentUserId: chosen.userId,
          enrollmentId: chosen.id,
          studentName: chosen.studentName.slice(0, 80),
          contactEmail: (chosen.contactEmail || 'student@skillblog.academy').slice(0, 160),
          programTitle: chosen.programTitle.slice(0, 120),
          title: cleanTitle,
          roundType,
          interviewerName: cleanInterviewer,
          scheduledDate,
          scheduledTime,
          durationMinutes: parsedDuration,
          meetingLink: cleanMeetLink,
          notes: cleanNotes,
          status: 'scheduled',
          scheduledBy: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onNotify(
          `Mock interview scheduled for ${chosen.studentName} on ${scheduledDate} at ${formatTime12h(scheduledTime)}.`
        );
        resetForm();
      }
    } catch (err) {
      logFirestoreError(
        err,
        editingRow ? OperationType.UPDATE : OperationType.CREATE,
        editingRow ? `mock_interviews/${editingRow.id}` : 'mock_interviews'
      );
      setFormError('Could not save mock interview. Please verify all fields and try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (row: MockInterview, status: MockInterviewStatus) => {
    setBusyId(row.id);
    onError(null);
    try {
      await updateDoc(doc(db, 'mock_interviews', row.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      onNotify(`Mock interview marked as ${status}.`);
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `mock_interviews/${row.id}`);
      onError('Unable to update mock interview status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    onError(null);
    try {
      await deleteDoc(doc(db, 'mock_interviews', id));
      setConfirmDeleteId(null);
      if (editingRow?.id === id) resetForm();
      onNotify('Mock interview deleted.');
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `mock_interviews/${id}`);
      onError('Unable to delete mock interview.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyLink = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      onNotify('Google Meet link copied to clipboard.');
    } catch {
      onNotify('Could not copy link automatically.');
    }
  };

  return (
    <section className="space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-200 bg-white/90 backdrop-blur-md p-4">
          <p className="text-xs text-slate-500">Total Interviews</p>
          <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
            {counts.total}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white/90 backdrop-blur-md p-4">
          <p className="text-xs text-slate-500">Scheduled</p>
          <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-indigo-600 mt-0.5 tabular-nums">
            {counts.scheduled}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white/90 backdrop-blur-md p-4">
          <p className="text-xs text-slate-500">Completed</p>
          <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-emerald-600 mt-0.5 tabular-nums">
            {counts.completed}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white/90 backdrop-blur-md p-4">
          <p className="text-xs text-slate-500">Cancelled</p>
          <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-slate-400 mt-0.5 tabular-nums">
            {counts.cancelled}
          </p>
        </div>
      </div>

      {/* Inline Google Meet Scheduler Block */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-indigo-200/80 bg-white/92 backdrop-blur-md p-6 shadow-sm space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 shrink-0">
              <CalendarClock className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {editingRow
                  ? `Edit Mock Interview — ${editingRow.studentName}`
                  : 'Schedule Mock Interview in Google Meet'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pick an enrolled student, set the date and time, and create a real Google Meet room
                hosted by your account. When launched, you start as host and students wait to be
                admitted.
              </p>
            </div>
          </div>
          {editingRow && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <X className="w-3.5 h-3.5" />
              Cancel Edit
            </button>
          )}
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
          >
            {formError}
          </div>
        )}

        {activeEnrollments.length === 0 && !editingRow ? (
          <p className="text-sm text-slate-500 py-2">
            No active student enrollments yet. Once a student enrolls, you can schedule a Google
            Meet mock interview for them here.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="mock-student-select"
                  className="block text-xs font-medium text-slate-700"
                >
                  Student
                </label>
                {editingRow ? (
                  <input
                    id="mock-student-select"
                    type="text"
                    readOnly
                    value={`${editingRow.studentName} · ${editingRow.programTitle}`}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700"
                  />
                ) : (
                  <select
                    id="mock-student-select"
                    value={selectedEnrollmentId}
                    onChange={(e) => setSelectedEnrollmentId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  >
                    {activeEnrollments.map((enr) => (
                      <option key={enr.id} value={enr.id}>
                        {enr.studentName} — {enr.programTitle} ({enr.status})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="mock-title-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  Interview Title
                </label>
                <input
                  id="mock-title-input"
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. React & JS Technical Mock Round"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="mock-round-select"
                  className="block text-xs font-medium text-slate-700"
                >
                  Interview Round
                </label>
                <select
                  id="mock-round-select"
                  value={roundType}
                  onChange={(e) => setRoundType(e.target.value as MockInterviewRound)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                >
                  {ROUND_TYPES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="mock-interviewer-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  Interviewer / Mentor
                </label>
                <input
                  id="mock-interviewer-input"
                  type="text"
                  required
                  maxLength={80}
                  value={interviewerName}
                  onChange={(e) => setInterviewerName(e.target.value)}
                  placeholder="Mentor name"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="mock-date-input"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Date
                  </label>
                  <input
                    id="mock-date-input"
                    type="date"
                    required
                    min={editingRow ? undefined : todayIsoDate()}
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="mock-time-input"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Start Time
                  </label>
                  <input
                    id="mock-time-input"
                    type="time"
                    required
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="mock-duration-select"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Duration
                  </label>
                  <select
                    id="mock-duration-select"
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  >
                    {DURATIONS.map((mins) => (
                      <option key={mins} value={mins}>
                        {mins} mins
                      </option>
                    ))}
                  </select>
                </div>

                {editingRow && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="mock-status-select"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Status
                    </label>
                    <select
                      id="mock-status-select"
                      value={statusDraft}
                      onChange={(e) => setStatusDraft(e.target.value as MockInterviewStatus)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                    >
                      <option value="scheduled">Scheduled</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="mock-meet-input"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Google Meet Link
                  </label>
                  <div className="flex items-center gap-3">
                    <a
                      href="https://meet.google.com/new"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      meet.google.com/new
                    </a>
                    <button
                      type="button"
                      disabled={creatingMeet || saving}
                      onClick={() => void handleCreateRealMeet()}
                      className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 transition-colors"
                    >
                      <RefreshCw className={`w-3 h-3 ${creatingMeet ? 'animate-spin' : ''}`} />
                      {creatingMeet ? 'Creating…' : 'Create Real Meet'}
                    </button>
                  </div>
                </div>
                <input
                  id="mock-meet-input"
                  type="url"
                  maxLength={160}
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                  placeholder="Click Create Real Meet or leave blank to auto-create on save"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-[family-name:var(--font-mono)] text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                />
                <p className="text-[11px] text-slate-500">
                  Host starts the room; students ask to join and wait for your approval.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="mock-notes-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  Prep Notes / Focus Topics (optional)
                </label>
                <input
                  id="mock-notes-input"
                  type="text"
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Keep IDE ready, review arrays & resume"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={saving || creatingMeet}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 text-white text-xs sm:text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 transition-colors"
              >
                <Video className="w-4 h-4" />
                {creatingMeet
                  ? 'Creating Google Meet…'
                  : saving
                    ? 'Saving…'
                    : editingRow
                      ? 'Save Interview Changes'
                      : 'Schedule Mock Interview'}
              </button>
            </div>
          </>
        )}
      </form>

      {/* Search & filter */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search student, title, round, mentor…"
            aria-label="Search mock interviews"
            className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter mock interviews by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | MockInterviewStatus)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-600 focus:outline-none self-start sm:self-auto"
        >
          <option value="all">All Statuses</option>
          <option value="scheduled">Scheduled</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {/* Scheduled Mock Interviews Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white/95 backdrop-blur-md">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Loading scheduled mock interviews…
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No mock interviews scheduled yet. Use the form above to schedule a Google Meet session.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Interview &amp; Round</th>
                <th className="py-3 px-4">Date &amp; Time</th>
                <th className="py-3 px-4">Google Meet</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row) => {
                const joinState = getScheduledTimeJoinState(
                  row.scheduledDate,
                  row.scheduledTime,
                  row.durationMinutes,
                  nowMs
                );
                return (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 align-top">
                      <p className="font-medium text-slate-900">{row.studentName}</p>
                      <p className="text-xs text-slate-500">{row.programTitle}</p>
                      <p className="text-[11px] text-slate-400">{row.contactEmail}</p>
                    </td>
                    <td className="py-3.5 px-4 align-top max-w-xs">
                      <p className="font-medium text-slate-900">{row.title}</p>
                      <p className="text-xs text-indigo-700 font-medium mt-0.5">
                        {row.roundType} · {row.interviewerName}
                      </p>
                      {row.notes && (
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{row.notes}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      <p className="font-[family-name:var(--font-mono)] text-xs font-semibold text-slate-900">
                        {row.scheduledDate}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {formatTime12h(row.scheduledTime)} · {row.durationMinutes}m
                      </p>
                      {row.status === 'scheduled' && (
                        <p
                          className={`text-[11px] mt-0.5 font-medium ${
                            joinState.phase === 'live' ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {joinState.label}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <div className="flex flex-col gap-1.5">
                        <a
                          href={row.meetingLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 hover:underline whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          Start as Host
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleCopyLink(row.meetingLink)}
                          className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 w-fit"
                        >
                          <Copy className="w-3 h-3" />
                          Copy link
                        </button>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <select
                        aria-label={`Status for ${row.title}`}
                        disabled={busyId === row.id}
                        value={row.status}
                        onChange={(e) =>
                          void handleQuickStatus(row, e.target.value as MockInterviewStatus)
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-600 focus:outline-none"
                      >
                        <option value="scheduled">Scheduled</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                      {row.status === 'completed' && (
                        <p className="inline-flex items-center gap-1 text-[11px] text-emerald-700 mt-1">
                          <CheckCircle2 className="w-3 h-3" /> Done
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                      {confirmDeleteId === row.id ? (
                        <div className="inline-flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-slate-500 hover:text-slate-900"
                          >
                            Keep
                          </button>
                          <button
                            type="button"
                            disabled={busyId === row.id}
                            onClick={() => void handleDelete(row.id)}
                            className="text-rose-600 font-semibold hover:text-rose-800"
                          >
                            Delete
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="Edit mock interview"
                            onClick={() => startEdit(row)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete mock interview"
                            onClick={() => setConfirmDeleteId(row.id)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
