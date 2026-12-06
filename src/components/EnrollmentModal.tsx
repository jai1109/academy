import React, { useEffect, useMemo, useRef, useState } from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { AlertCircle, Check, Lock, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  ALLOWED_SOFTWARE_MODULES,
  BATCH_SLOTS,
  LEARNING_MODES,
  PHONE_REGEX,
  SCHOOL_BOARDS,
  SOFTWARE_COURSES,
  TUITION_BANDS,
} from '../data/catalog';
import type {
  BatchSlot,
  BoardOption,
  Enrollment,
  EnrollmentPrefill,
  LearningMode,
  TrackType,
} from '../types/academy';

interface EnrollmentModalProps {
  open: boolean;
  prefill: EnrollmentPrefill | null;
  editingEnrollment: Enrollment | null;
  guestContact?: { name: string; phone: string } | null;
  onClose: () => void;
  onSubmitted: (message: string) => void;
}

const ALL_GRADES = TUITION_BANDS.flatMap((b) => b.grades);

function getBandForGrade(grade: string) {
  return (
    TUITION_BANDS.find((b) => b.grades.includes(grade)) ?? TUITION_BANDS[TUITION_BANDS.length - 1]
  );
}

export function EnrollmentModal({
  open,
  prefill,
  editingEnrollment,
  guestContact,
  onClose,
  onSubmitted,
}: EnrollmentModalProps) {
  const { user, profile, signInWithGoogle, signingIn, ensureUserProfileDoc } = useAuth();
  const isEditing = Boolean(editingEnrollment);

  const [trackType, setTrackType] = useState<TrackType>('software_training');
  const [courseId, setCourseId] = useState<string>(SOFTWARE_COURSES[0].id);
  const [gradeLevel, setGradeLevel] = useState<string>('Class 10');
  const [board, setBoard] = useState<Exclude<BoardOption, 'Not Applicable'>>('CBSE');
  const [subjects, setSubjects] = useState<string[]>(['Core Programming Track']);
  const [preferredBatch, setPreferredBatch] = useState<BatchSlot>('Evening (6:00–8:00 PM)');
  const [learningMode, setLearningMode] = useState<LearningMode>('Live Online');
  const [studentName, setStudentName] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    setError(null);

    if (editingEnrollment) {
      setTrackType(editingEnrollment.trackType);
      setCourseId(editingEnrollment.programId);
      setGradeLevel(editingEnrollment.gradeLevel);
      setBoard(
        editingEnrollment.board === 'Not Applicable' ? 'CBSE' : editingEnrollment.board
      );
      setSubjects(editingEnrollment.subjects);
      setPreferredBatch(editingEnrollment.preferredBatch);
      setLearningMode(editingEnrollment.learningMode);
      setStudentName(editingEnrollment.studentName);
      setGuardianName(editingEnrollment.guardianName);
      setContactPhone(editingEnrollment.contactPhone);
      setNotes(editingEnrollment.notes);
      return;
    }

    const baseName = profile?.displayName || user?.displayName || guestContact?.name || '';
    const basePhone = profile?.phone || guestContact?.phone || '';
    setStudentName(baseName);
    setContactPhone(basePhone);
    setGuardianName('');
    setNotes('');

    if (prefill) {
      setTrackType(prefill.trackType);
      if (prefill.trackType === 'software_training') {
        setCourseId(prefill.programId);
        setSubjects(
          prefill.subjects?.length ? prefill.subjects : ['Core Programming Track']
        );
        setPreferredBatch(prefill.preferredBatch ?? 'Evening (6:00–8:00 PM)');
      } else {
        setGradeLevel(prefill.gradeLevel ?? 'Class 10');
        setBoard(
          prefill.board && prefill.board !== 'Not Applicable' ? prefill.board : 'CBSE'
        );
        setSubjects(
          prefill.subjects?.length ? prefill.subjects : ['Mathematics', 'Science']
        );
        setPreferredBatch(prefill.preferredBatch ?? 'After-School (3:30–5:30 PM)');
      }
      setLearningMode(prefill.learningMode ?? 'Live Online');
    } else {
      setTrackType('software_training');
      setCourseId(SOFTWARE_COURSES[0].id);
      setSubjects([...SOFTWARE_COURSES[0].recommendedModules]);
      setPreferredBatch('Evening (6:00–8:00 PM)');
      setLearningMode('Live Online');
    }
  }, [open, prefill, editingEnrollment, guestContact, profile, user]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const selectedCourse = useMemo(
    () => SOFTWARE_COURSES.find((c) => c.id === courseId) ?? SOFTWARE_COURSES[0],
    [courseId]
  );

  const selectedBand = useMemo(() => getBandForGrade(gradeLevel), [gradeLevel]);

  const handleTrackSwitch = (nextTrack: TrackType) => {
    if (isEditing) return;
    setTrackType(nextTrack);
    if (nextTrack === 'software_training') {
      setSubjects([...selectedCourse.recommendedModules]);
      setPreferredBatch('Evening (6:00–8:00 PM)');
    } else {
      setSubjects(['Mathematics', 'Science']);
      setPreferredBatch('After-School (3:30–5:30 PM)');
    }
  };

  const toggleItem = (item: string) => {
    if (isEditing) return;
    setSubjects((prev) => {
      if (prev.includes(item)) {
        if (prev.length === 1) return prev;
        return prev.filter((s) => s !== item);
      }
      if (prev.length >= 6) return prev;
      return [...prev, item];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanStudentName = studentName.trim().slice(0, 80);
    const cleanGuardianName = guardianName.trim().slice(0, 80);
    const cleanPhone = contactPhone.trim().slice(0, 24);
    const cleanNotes = notes.trim().slice(0, 400);

    if (cleanStudentName.length < 2) {
      setError('Please enter the student’s full name (at least 2 characters).');
      return;
    }
    if (!PHONE_REGEX.test(cleanPhone)) {
      setError('Please enter a valid contact phone number (7–24 digits).');
      return;
    }
    if (trackType === 'school_tuition' && cleanGuardianName.length < 2) {
      setError('Please enter a parent or guardian name for Class 1–10 tuition enrollments.');
      return;
    }

    setSubmitting(true);
    try {
      let activeUser = auth.currentUser ?? user;
      if (!activeUser || !activeUser.email) {
        const res = await signInWithGoogle({
          displayName: cleanStudentName,
          phone: cleanPhone,
        });
        if (!res.ok || !auth.currentUser || !auth.currentUser.email) {
          setError('Google verification is required to save your enrollment to Firebase.');
          setSubmitting(false);
          return;
        }
        activeUser = auth.currentUser;
      }

      if (editingEnrollment) {
        const path = `enrollments/${editingEnrollment.id}`;
        try {
          await updateDoc(doc(db, 'enrollments', editingEnrollment.id), {
            studentName: cleanStudentName,
            guardianName: cleanGuardianName,
            contactPhone: cleanPhone,
            preferredBatch,
            learningMode,
            notes: cleanNotes,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
        onSubmitted('Enrollment details updated successfully.');
        return;
      }

      await ensureUserProfileDoc(activeUser, {
        displayName: cleanStudentName,
        phone: cleanPhone,
      });

      const isSoftware = trackType === 'software_training';
      const programId = isSoftware
        ? selectedCourse.id
        : `tuition-${gradeLevel.toLowerCase().replace(/\s+/g, '-')}`;
      const programTitle = isSoftware
        ? selectedCourse.title
        : `${gradeLevel} Tuition (${board})`;

      const validPool: readonly string[] = isSoftware
        ? ALLOWED_SOFTWARE_MODULES
        : selectedBand.availableSubjects;
      const sanitizedSubjects = subjects.filter((s) => validPool.includes(s)).slice(0, 6);
      const finalSubjects =
        sanitizedSubjects.length > 0
          ? sanitizedSubjects
          : isSoftware
            ? ['Core Programming Track']
            : ['Mathematics'];

      const payload = {
        userId: activeUser.uid,
        trackType,
        programId,
        programTitle,
        studentName: cleanStudentName,
        guardianName: cleanGuardianName,
        contactEmail: (activeUser.email ?? '').slice(0, 160),
        contactPhone: cleanPhone,
        gradeLevel: isSoftware ? selectedCourse.level : gradeLevel,
        board: isSoftware ? ('Not Applicable' as const) : board,
        subjects: finalSubjects,
        preferredBatch,
        learningMode,
        monthlyFee: 0,
        notes: cleanNotes,
        status: 'pending' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      let newEnrollmentId = '';
      try {
        const docRef = await addDoc(collection(db, 'enrollments'), payload);
        newEnrollmentId = docRef.id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'enrollments');
      }

      // Send admin notification email via server-side endpoint (non-blocking for enrollment save)
      let emailSent = false;
      try {
        const idToken = await activeUser.getIdToken();
        const notifyRes = await fetch('/api/enrollments/notify-admin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            enrollmentId: newEnrollmentId,
            trackType,
            programTitle,
            studentName: cleanStudentName,
            guardianName: cleanGuardianName,
            contactPhone: cleanPhone,
            gradeLevel: payload.gradeLevel,
            board: payload.board,
            subjects: finalSubjects,
            preferredBatch,
            learningMode,
            notes: cleanNotes,
          }),
        });
        if (notifyRes.ok) {
          const result = (await notifyRes.json()) as { sent?: boolean };
          emailSent = Boolean(result.sent);
        }
      } catch {
        // Keep enrollment successful even if email delivery is unavailable
      }

      onSubmitted(
        emailSent
          ? `Application saved for ${programTitle} and the admin has been notified by email.`
          : `Application saved for ${programTitle}. Track status in your portal.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save enrollment.';
      setError(
        msg.startsWith('{')
          ? 'Permission denied while saving enrollment. Please try signing in again.'
          : msg
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="enroll-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="my-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div>
            <h2
              id="enroll-modal-title"
              className="text-xl font-bold tracking-tight text-slate-900"
            >
              {isEditing ? 'Edit Pending Enrollment' : 'Student Enrollment'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              {isEditing
                ? `${editingEnrollment?.programTitle} · Flexible fee`
                : 'Choose a programming track or Class 1–10 tuition batch.'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close enrollment form"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5">
          {!user && (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-xs text-sky-900">
              <div className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <span>
                  Click <strong>Sign in &amp; Submit</strong> below to verify with Google and save
                  your application to Firebase.
                </span>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!isEditing && (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => handleTrackSwitch('software_training')}
                className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                  trackType === 'software_training'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Software Training
              </button>
              <button
                type="button"
                onClick={() => handleTrackSwitch('school_tuition')}
                className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                  trackType === 'school_tuition'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                School Tuitions (1–10)
              </button>
            </div>
          )}

          {!isEditing && trackType === 'software_training' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="course-select" className="block text-xs font-medium text-slate-700">
                  Programming Course
                </label>
                <select
                  id="course-select"
                  value={courseId}
                  onChange={(e) => {
                    const next =
                      SOFTWARE_COURSES.find((c) => c.id === e.target.value) ?? SOFTWARE_COURSES[0];
                    setCourseId(next.id);
                    setSubjects([...next.recommendedModules]);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  {SOFTWARE_COURSES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.level} · {c.durationWeeks} weeks)
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">Focus Modules</span>
                <div className="flex flex-wrap gap-2">
                  {ALLOWED_SOFTWARE_MODULES.map((mod) => {
                    const active = subjects.includes(mod);
                    return (
                      <button
                        key={mod}
                        type="button"
                        onClick={() => toggleItem(mod)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-sky-50 border-sky-600 text-sky-800'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                        <span>{mod}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {!isEditing && trackType === 'school_tuition' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="grade-select" className="block text-xs font-medium text-slate-700">
                    Class (1st to 10th)
                  </label>
                  <select
                    id="grade-select"
                    value={gradeLevel}
                    onChange={(e) => {
                      const nextGrade = e.target.value;
                      setGradeLevel(nextGrade);
                      const nextBand = getBandForGrade(nextGrade);
                      setSubjects((prev) => {
                        const valid = prev.filter((s) =>
                          nextBand.availableSubjects.includes(s)
                        );
                        return valid.length ? valid : ['Mathematics', 'Science'];
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    {ALL_GRADES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="board-select" className="block text-xs font-medium text-slate-700">
                    School Board
                  </label>
                  <select
                    id="board-select"
                    value={board}
                    onChange={(e) =>
                      setBoard(e.target.value as Exclude<BoardOption, 'Not Applicable'>)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    {SCHOOL_BOARDS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">
                  Subjects ({subjects.length} selected)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {selectedBand.availableSubjects.map((sub) => {
                    const active = subjects.includes(sub);
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => toggleItem(sub)}
                        className={`inline-flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <span className="truncate">{sub}</span>
                        {active && <Check className="w-3 h-3 text-emerald-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="student-name" className="block text-xs font-medium text-slate-700">
                Student Full Name *
              </label>
              <input
                id="student-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="guardian-name" className="block text-xs font-medium text-slate-700">
                Parent / Guardian {trackType === 'school_tuition' ? '*' : '(optional)'}
              </label>
              <input
                id="guardian-name"
                type="text"
                maxLength={80}
                required={trackType === 'school_tuition'}
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="e.g. Priya Sharma"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="contact-phone" className="block text-xs font-medium text-slate-700">
                Contact Phone *
              </label>
              <input
                id="contact-phone"
                type="tel"
                required
                minLength={7}
                maxLength={24}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none font-[family-name:var(--font-mono)]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="learning-mode" className="block text-xs font-medium text-slate-700">
                Learning Mode
              </label>
              <select
                id="learning-mode"
                value={learningMode}
                onChange={(e) => setLearningMode(e.target.value as LearningMode)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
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
            <label htmlFor="batch-slot" className="block text-xs font-medium text-slate-700">
              Preferred Batch Timing
            </label>
            <select
              id="batch-slot"
              value={preferredBatch}
              onChange={(e) => setPreferredBatch(e.target.value as BatchSlot)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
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
              <label htmlFor="enroll-notes" className="font-medium text-slate-700">
                Notes (optional)
              </label>
              <span className="text-slate-400 tabular-nums">{notes.length}/400</span>
            </div>
            <textarea
              id="enroll-notes"
              rows={2}
              maxLength={400}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Prior experience, target exams, or weak chapters…"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none resize-none"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-slate-200 pt-4">
            <p className="text-xs text-slate-500">
              Fees are flexible &amp; discussed before joining.
            </p>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || signingIn}
                className="px-5 py-2 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                {submitting || signingIn
                  ? 'Saving…'
                  : isEditing
                    ? 'Save Changes'
                    : user
                      ? 'Submit Enrollment'
                      : 'Sign in & Submit'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
