import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  KeyRound,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, logFirestoreError, OperationType } from '../firebase';
import { BATCH_SLOTS, LEARNING_MODES } from '../data/catalog';
import {
  getDemoJoinState,
  isValidGoogleMeetLink,
  normalizeGoogleMeetLink,
} from '../utils/demoMeet';
import { createRealGoogleMeetSpace } from '../utils/googleMeetApi';
import { AdminAccessPanel } from './AdminAccessPanel';
import { AdminMockInterviewsPanel } from './AdminMockInterviewsPanel';
import { PortalNoticeModal, type PortalPopupNotice } from './PortalNoticeModal';
import type {
  Assessment,
  AssessmentActivityType,
  AssessmentStatus,
  BatchSlot,
  DemoRequest,
  DemoRequestStatus,
  Enrollment,
  EnrollmentStatus,
  LearningMode,
  MockInterview,
  TrackType,
  UserProfile,
} from '../types/academy';

interface AdminPortalProps {
  onBackHome: () => void;
  onNotify: (message: string) => void;
}

type AdminTab = 'admissions' | 'demos' | 'mocks' | 'assessments' | 'students' | 'access';

const ACTIVITY_TYPES: AssessmentActivityType[] = [
  'Quiz',
  'Assignment',
  'Project Review',
  'Mock Exam',
  'Lab Activity',
];

const ASSESSMENT_STATUSES: Array<{ value: AssessmentStatus; label: string }> = [
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'graded', label: 'Graded' },
];

function sortByCreatedDesc<T extends { createdAt: { toMillis: () => number } | null | undefined }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const aMs = typeof a.createdAt?.toMillis === 'function' ? a.createdAt.toMillis() : Date.now();
    const bMs = typeof b.createdAt?.toMillis === 'function' ? b.createdAt.toMillis() : Date.now();
    return bMs - aMs;
  });
}

function defaultDueDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  return d.toISOString().slice(0, 10);
}

export function AdminPortal({ onBackHome, onNotify }: AdminPortalProps) {
  const { user, authReady, isAdmin, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('admissions');
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loadingEnrollments, setLoadingEnrollments] = useState(true);
  const [trackFilter, setTrackFilter] = useState<'all' | TrackType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | EnrollmentStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDeleteEnrollmentId, setConfirmDeleteEnrollmentId] = useState<string | null>(null);
  const [editingNotesRow, setEditingNotesRow] = useState<Enrollment | null>(null);
  const [notesDraft, setNotesDraft] = useState('');

  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [loadingAssessments, setLoadingAssessments] = useState(true);
  const [assessFilterStatus, setAssessFilterStatus] = useState<'all' | AssessmentStatus>('all');
  const [assessSearch, setAssessSearch] = useState('');
  const [confirmDeleteAssessId, setConfirmDeleteAssessId] = useState<string | null>(null);

  const [assessModalOpen, setAssessModalOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null);
  const [targetEnrollmentId, setTargetEnrollmentId] = useState('');
  const [assessTitle, setAssessTitle] = useState('');
  const [assessType, setAssessType] = useState<AssessmentActivityType>('Quiz');
  const [assessDueDate, setAssessDueDate] = useState(defaultDueDate());
  const [assessScore, setAssessScore] = useState('0');
  const [assessMaxScore, setAssessMaxScore] = useState('100');
  const [assessStatus, setAssessStatus] = useState<AssessmentStatus>('assigned');
  const [assessRemarks, setAssessRemarks] = useState('');
  const [assessFormError, setAssessFormError] = useState<string | null>(null);
  const [savingAssessment, setSavingAssessment] = useState(false);

  const [demoRequests, setDemoRequests] = useState<DemoRequest[]>([]);
  const [loadingDemos, setLoadingDemos] = useState(true);
  const [demoFilterStatus, setDemoFilterStatus] = useState<'all' | DemoRequestStatus>('all');
  const [demoSearch, setDemoSearch] = useState('');
  const [confirmDeleteDemoId, setConfirmDeleteDemoId] = useState<string | null>(null);
  const [editingDemoRow, setEditingDemoRow] = useState<DemoRequest | null>(null);
  const [demoDateDraft, setDemoDateDraft] = useState('');
  const [demoSlotDraft, setDemoSlotDraft] = useState<BatchSlot>('Evening (6:00–8:00 PM)');
  const [demoModeDraft, setDemoModeDraft] = useState<LearningMode>('Live Online');
  const [demoStatusDraft, setDemoStatusDraft] = useState<DemoRequestStatus>('scheduled');
  const [demoAdminNoteDraft, setDemoAdminNoteDraft] = useState('');
  const [demoMeetLinkDraft, setDemoMeetLinkDraft] = useState('');
  const [creatingDemoMeet, setCreatingDemoMeet] = useState(false);

  const [mockInterviews, setMockInterviews] = useState<MockInterview[]>([]);
  const [loadingMocks, setLoadingMocks] = useState(true);

  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [popupNotices, setPopupNotices] = useState<PortalPopupNotice[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const seenAssessRef = useRef<Record<string, AssessmentStatus>>({});
  const seenLoadedRef = useRef(false);

  const uid = user?.uid;

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!uid) {
      seenAssessRef.current = {};
      seenLoadedRef.current = false;
      return;
    }
    try {
      const raw = window.localStorage.getItem(`bytebridge_admin_seen_${uid}`);
      seenAssessRef.current = raw ? (JSON.parse(raw) as Record<string, AssessmentStatus>) : {};
    } catch {
      seenAssessRef.current = {};
    }
    seenLoadedRef.current = true;
  }, [uid]);

  const persistSeenAssess = (map: Record<string, AssessmentStatus>) => {
    if (!uid) return;
    seenAssessRef.current = map;
    try {
      window.localStorage.setItem(`bytebridge_admin_seen_${uid}`, JSON.stringify(map));
    } catch {
      // Ignore storage quota errors
    }
  };

  useEffect(() => {
    if (!authReady || !uid || !isAdmin) return;
    setLoadingEnrollments(true);
    const q = query(collection(db, 'enrollments'), limit(150));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const rows: Enrollment[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Enrollment, 'id'>),
        }));
        setEnrollments(sortByCreatedDesc(rows));
        setLoadingEnrollments(false);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'enrollments');
        setBannerError('Unable to load enrollments. Please verify administrator permissions.');
        setLoadingEnrollments(false);
      }
    );
    return unsubscribe;
  }, [authReady, uid, isAdmin]);

  useEffect(() => {
    if (!authReady || !uid || !isAdmin) return;
    setLoadingAssessments(true);
    const q = query(collection(db, 'assessments'), limit(150));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const rows: Assessment[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Assessment, 'id'>),
        }));
        const sorted = sortByCreatedDesc(rows);
        setAssessments(sorted);
        setLoadingAssessments(false);

        if (seenLoadedRef.current) {
          const prevMap = { ...seenAssessRef.current };
          const newlyNotified: PortalPopupNotice[] = [];
          for (const row of sorted) {
            const prevStatus = prevMap[row.id];
            if (row.status === 'submitted' && prevStatus !== 'submitted') {
              newlyNotified.push({
                id: `${row.id}-submitted`,
                kind: 'submitted',
                heading: 'Student Submitted Assessment',
                title: row.title,
                subtitle: `${row.studentName} · ${row.programTitle} (${row.activityType})`,
                detail: row.studentNote
                  ? `Student note: ${row.studentNote}`
                  : 'Ready for your review and grading.',
              });
            }
            prevMap[row.id] = row.status;
          }
          persistSeenAssess(prevMap);
          if (newlyNotified.length > 0) {
            setPopupNotices((prev) => [...prev, ...newlyNotified]);
          }
        }
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'assessments');
        setBannerError('Unable to load student assessments.');
        setLoadingAssessments(false);
      }
    );
    return unsubscribe;
  }, [authReady, uid, isAdmin]);

  useEffect(() => {
    if (!authReady || !uid || !isAdmin) return;
    setLoadingDemos(true);
    const q = query(collection(db, 'demo_requests'), limit(150));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const rows: DemoRequest[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DemoRequest, 'id'>),
        }));
        setDemoRequests(sortByCreatedDesc(rows));
        setLoadingDemos(false);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'demo_requests');
        setBannerError('Unable to load demo class requests.');
        setLoadingDemos(false);
      }
    );
    return unsubscribe;
  }, [authReady, uid, isAdmin]);

  useEffect(() => {
    if (!authReady || !uid || !isAdmin) return;
    setLoadingMocks(true);
    const q = query(collection(db, 'mock_interviews'), limit(150));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const rows: MockInterview[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MockInterview, 'id'>),
        }));
        setMockInterviews(sortByCreatedDesc(rows));
        setLoadingMocks(false);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'mock_interviews');
        setBannerError('Unable to load mock interviews.');
        setLoadingMocks(false);
      }
    );
    return unsubscribe;
  }, [authReady, uid, isAdmin]);

  useEffect(() => {
    if (!authReady || !uid || !isAdmin || activeTab !== 'students') return;
    setLoadingUsers(true);
    const q = query(collection(db, 'users'), limit(150));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const rows: UserProfile[] = snap.docs.map((d) => d.data() as UserProfile);
        setUsersList(sortByCreatedDesc(rows));
        setLoadingUsers(false);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'users');
        setBannerError('Unable to load registered student accounts.');
        setLoadingUsers(false);
      }
    );
    return unsubscribe;
  }, [authReady, uid, isAdmin, activeTab]);

  const updateEnrollmentField = async (
    id: string,
    patch: Partial<{
      status: EnrollmentStatus;
      preferredBatch: BatchSlot;
      learningMode: LearningMode;
      notes: string;
    }>,
    toastMessage: string
  ) => {
    setBusyId(id);
    setBannerError(null);
    try {
      await updateDoc(doc(db, 'enrollments', id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      onNotify(toastMessage);
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `enrollments/${id}`);
      setBannerError('Failed to update enrollment record. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteEnrollment = async (id: string) => {
    setBusyId(id);
    setBannerError(null);
    try {
      await deleteDoc(doc(db, 'enrollments', id));
      setConfirmDeleteEnrollmentId(null);
      onNotify('Enrollment record deleted.');
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `enrollments/${id}`);
      setBannerError('Could not delete enrollment record.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNotesRow) return;
    await updateEnrollmentField(
      editingNotesRow.id,
      { notes: notesDraft.trim().slice(0, 400) },
      'Admission notes updated.'
    );
    setEditingNotesRow(null);
  };

  const openCreateAssessmentModal = (enrollment?: Enrollment) => {
    setEditingAssessment(null);
    setAssessFormError(null);
    const defaultEnr = enrollment ?? enrollments[0];
    setTargetEnrollmentId(defaultEnr?.id ?? '');
    setAssessTitle('');
    setAssessType(defaultEnr?.trackType === 'software_training' ? 'Lab Activity' : 'Quiz');
    setAssessDueDate(defaultDueDate());
    setAssessScore('0');
    setAssessMaxScore('100');
    setAssessStatus('assigned');
    setAssessRemarks('');
    setAssessModalOpen(true);
  };

  const openEditAssessmentModal = (item: Assessment) => {
    setEditingAssessment(item);
    setAssessFormError(null);
    setTargetEnrollmentId(item.enrollmentId);
    setAssessTitle(item.title);
    setAssessType(item.activityType);
    setAssessDueDate(item.dueDate);
    setAssessScore(String(item.score));
    setAssessMaxScore(String(item.maxScore));
    setAssessStatus(item.status);
    setAssessRemarks(item.remarks);
    setAssessModalOpen(true);
  };

  const handleSaveAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssessFormError(null);
    if (!user) return;

    const cleanTitle = assessTitle.trim().slice(0, 120);
    const cleanRemarks = assessRemarks.trim().slice(0, 500);
    const parsedScore = Number(assessScore);
    const parsedMax = Number(assessMaxScore);

    if (cleanTitle.length < 2) {
      setAssessFormError('Enter an assessment title (at least 2 characters).');
      return;
    }
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(assessDueDate)) {
      setAssessFormError('Please select a valid due date.');
      return;
    }
    if (!Number.isFinite(parsedMax) || parsedMax < 1 || parsedMax > 1000) {
      setAssessFormError('Max score must be between 1 and 1000.');
      return;
    }
    if (!Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > parsedMax) {
      setAssessFormError(`Score must be between 0 and ${parsedMax}.`);
      return;
    }

    setSavingAssessment(true);
    try {
      if (editingAssessment) {
        await updateDoc(doc(db, 'assessments', editingAssessment.id), {
          title: cleanTitle,
          activityType: assessType,
          dueDate: assessDueDate,
          score: parsedScore,
          maxScore: parsedMax,
          status: assessStatus,
          remarks: cleanRemarks,
          updatedAt: serverTimestamp(),
        });
        persistSeenAssess({ ...seenAssessRef.current, [editingAssessment.id]: assessStatus });
        setAssessModalOpen(false);
        if (assessStatus === 'graded') {
          setPopupNotices((prev) => [
            ...prev,
            {
              id: `${editingAssessment.id}-graded`,
              kind: 'graded',
              heading: 'Assessment Graded!',
              title: cleanTitle,
              subtitle: `${editingAssessment.studentName} · ${editingAssessment.programTitle}`,
              scoreText: `${parsedScore} / ${parsedMax}`,
              detail: cleanRemarks
                ? `Feedback sent: ${cleanRemarks}`
                : 'The student will see this grade notification in their portal.',
            },
          ]);
        }
        onNotify(
          assessStatus === 'graded'
            ? `Graded ${editingAssessment.studentName}'s assessment (${parsedScore}/${parsedMax}).`
            : 'Student assessment updated.'
        );
      } else {
        const chosenEnrollment = enrollments.find((row) => row.id === targetEnrollmentId);
        if (!chosenEnrollment) {
          setAssessFormError('Please select an enrolled student.');
          setSavingAssessment(false);
          return;
        }

        await addDoc(collection(db, 'assessments'), {
          studentUserId: chosenEnrollment.userId,
          enrollmentId: chosenEnrollment.id,
          studentName: chosenEnrollment.studentName.slice(0, 80),
          programTitle: chosenEnrollment.programTitle.slice(0, 120),
          trackType: chosenEnrollment.trackType,
          title: cleanTitle,
          activityType: assessType,
          dueDate: assessDueDate,
          score: parsedScore,
          maxScore: parsedMax,
          status: assessStatus,
          remarks: cleanRemarks,
          studentNote: '',
          assignedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setAssessModalOpen(false);
        setActiveTab('assessments');
        onNotify(`Assessment assigned to ${chosenEnrollment.studentName}.`);
      }
    } catch (err) {
      logFirestoreError(
        err,
        editingAssessment ? OperationType.UPDATE : OperationType.CREATE,
        editingAssessment ? `assessments/${editingAssessment.id}` : 'assessments'
      );
      setAssessFormError('Could not save assessment. Please verify fields and retry.');
    } finally {
      setSavingAssessment(false);
    }
  };

  const handleDeleteAssessment = async (id: string) => {
    setBusyId(id);
    try {
      await deleteDoc(doc(db, 'assessments', id));
      setConfirmDeleteAssessId(null);
      onNotify('Assessment deleted.');
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `assessments/${id}`);
      setBannerError('Unable to delete assessment.');
    } finally {
      setBusyId(null);
    }
  };

  const openScheduleDemoModal = (demo: DemoRequest) => {
    setEditingDemoRow(demo);
    setDemoDateDraft(demo.preferredDate);
    setDemoSlotDraft(demo.preferredTimeSlot);
    setDemoModeDraft(demo.learningMode);
    const nextStatus = demo.status === 'requested' ? 'scheduled' : demo.status;
    setDemoStatusDraft(nextStatus);
    setDemoAdminNoteDraft(demo.adminNote);
    setDemoMeetLinkDraft(demo.meetingLink ?? '');
  };

  const handleCreateDemoMeet = async () => {
    setBannerError(null);
    setCreatingDemoMeet(true);
    try {
      const space = await createRealGoogleMeetSpace(user?.email);
      setDemoMeetLinkDraft(space.meetingUri);
      onNotify(
        'Real Google Meet room created. Open the link as host to start the demo and admit students.'
      );
    } catch (err) {
      setBannerError(
        err instanceof Error
          ? err.message
          : 'Could not create a Google Meet room right now. Please try again.'
      );
    } finally {
      setCreatingDemoMeet(false);
    }
  };

  const handleSaveDemoSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDemoRow) return;
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(demoDateDraft)) {
      setBannerError('Please enter a valid demo date.');
      return;
    }

    let finalMeetLink = normalizeGoogleMeetLink(demoMeetLinkDraft);
    setBannerError(null);

    if (demoStatusDraft === 'scheduled' && !finalMeetLink) {
      setCreatingDemoMeet(true);
      try {
        const space = await createRealGoogleMeetSpace(user?.email);
        finalMeetLink = normalizeGoogleMeetLink(space.meetingUri);
        setDemoMeetLinkDraft(finalMeetLink);
      } catch (err) {
        setBannerError(
          err instanceof Error
            ? err.message
            : 'Could not create a Google Meet room. Click Create Real Meet or paste a link from meet.google.com/new.'
        );
        setCreatingDemoMeet(false);
        return;
      } finally {
        setCreatingDemoMeet(false);
      }
    }

    if (finalMeetLink && !isValidGoogleMeetLink(finalMeetLink)) {
      setBannerError(
        'Google Meet link must start with https://meet.google.com/ followed by letters, numbers, or hyphens.'
      );
      return;
    }

    setBusyId(editingDemoRow.id);
    try {
      await updateDoc(doc(db, 'demo_requests', editingDemoRow.id), {
        preferredDate: demoDateDraft,
        preferredTimeSlot: demoSlotDraft,
        learningMode: demoModeDraft,
        status: demoStatusDraft,
        adminNote: demoAdminNoteDraft.trim().slice(0, 400),
        meetingLink: finalMeetLink,
        updatedAt: serverTimestamp(),
      });
      setEditingDemoRow(null);
      onNotify(
        demoStatusDraft === 'scheduled'
          ? `Demo scheduled for ${editingDemoRow.studentName} with a real Google Meet room.`
          : `Demo class updated for ${editingDemoRow.studentName}.`
      );
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `demo_requests/${editingDemoRow.id}`);
      setBannerError('Could not update demo class request.');
    } finally {
      setBusyId(null);
    }
  };

  const updateDemoStatusQuick = async (demo: DemoRequest, status: DemoRequestStatus) => {
    setBusyId(demo.id);
    setBannerError(null);
    const shouldCreateMeet = status === 'scheduled' && !demo.meetingLink;
    let createdLink = demo.meetingLink ?? '';
    try {
      if (shouldCreateMeet) {
        const space = await createRealGoogleMeetSpace(user?.email);
        createdLink = normalizeGoogleMeetLink(space.meetingUri);
      }
      await updateDoc(doc(db, 'demo_requests', demo.id), {
        status,
        ...(shouldCreateMeet ? { meetingLink: createdLink } : {}),
        updatedAt: serverTimestamp(),
      });
      onNotify(
        shouldCreateMeet
          ? 'Demo scheduled with a real Google Meet room hosted by your account.'
          : `Demo class marked as ${status}.`
      );
    } catch (err) {
      if (shouldCreateMeet && !createdLink) {
        setBannerError(
          err instanceof Error
            ? err.message
            : 'Could not create a Google Meet room right now. Please try scheduling from the Edit modal.'
        );
      } else {
        logFirestoreError(err, OperationType.UPDATE, `demo_requests/${demo.id}`);
        setBannerError('Could not update demo class status.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyMeetLink = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      onNotify('Google Meet link copied to clipboard.');
    } catch {
      onNotify('Could not copy link automatically.');
    }
  };

  const handleDeleteDemo = async (id: string) => {
    setBusyId(id);
    setBannerError(null);
    try {
      await deleteDoc(doc(db, 'demo_requests', id));
      setConfirmDeleteDemoId(null);
      onNotify('Demo request deleted.');
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `demo_requests/${id}`);
      setBannerError('Unable to delete demo request.');
    } finally {
      setBusyId(null);
    }
  };

  const enrollmentCounts = useMemo(() => {
    return enrollments.reduce(
      (acc, r) => {
        acc.total += 1;
        acc[r.status] += 1;
        return acc;
      },
      { total: 0, pending: 0, approved: 0, waitlisted: 0, cancelled: 0 }
    );
  }, [enrollments]);

  const filteredEnrollments = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return enrollments.filter((row) => {
      if (trackFilter !== 'all' && row.trackType !== trackFilter) return false;
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (!term) return true;
      return (
        row.studentName.toLowerCase().includes(term) ||
        row.programTitle.toLowerCase().includes(term) ||
        row.contactEmail.toLowerCase().includes(term) ||
        row.contactPhone.toLowerCase().includes(term)
      );
    });
  }, [enrollments, trackFilter, statusFilter, searchTerm]);

  const assessmentCounts = useMemo(() => {
    return assessments.reduce(
      (acc, a) => {
        acc.total += 1;
        acc[a.status] += 1;
        return acc;
      },
      { total: 0, assigned: 0, in_progress: 0, submitted: 0, graded: 0 }
    );
  }, [assessments]);

  const filteredAssessments = useMemo(() => {
    const term = assessSearch.trim().toLowerCase();
    return assessments.filter((row) => {
      if (assessFilterStatus !== 'all' && row.status !== assessFilterStatus) return false;
      if (!term) return true;
      return (
        row.studentName.toLowerCase().includes(term) ||
        row.title.toLowerCase().includes(term) ||
        row.programTitle.toLowerCase().includes(term) ||
        row.activityType.toLowerCase().includes(term)
      );
    });
  }, [assessments, assessFilterStatus, assessSearch]);

  const demoCounts = useMemo(() => {
    return demoRequests.reduce(
      (acc, d) => {
        acc.total += 1;
        acc[d.status] += 1;
        return acc;
      },
      { total: 0, requested: 0, scheduled: 0, completed: 0, cancelled: 0 }
    );
  }, [demoRequests]);

  const filteredDemos = useMemo(() => {
    const term = demoSearch.trim().toLowerCase();
    return demoRequests.filter((row) => {
      if (demoFilterStatus !== 'all' && row.status !== demoFilterStatus) return false;
      if (!term) return true;
      return (
        row.studentName.toLowerCase().includes(term) ||
        row.programTitle.toLowerCase().includes(term) ||
        row.contactPhone.toLowerCase().includes(term) ||
        row.contactEmail.toLowerCase().includes(term)
      );
    });
  }, [demoRequests, demoFilterStatus, demoSearch]);

  if (!user || !isAdmin) {
    return (
      <main className="flex-1 bg-transparent flex items-center justify-center px-6 py-16">
        <div className="max-w-md w-full rounded-2xl border border-rose-200 bg-white p-8 text-center space-y-4">
          <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">Administrator Access Required</h1>
          <p className="text-sm text-slate-600">
            This console is restricted to verified academy administrators.
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="px-5 py-2.5 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700"
          >
            Return to Website
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 bg-transparent py-8 lg:py-10">
      <div className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 space-y-7">
        <div className="flex flex-col gap-5 border-b border-slate-200 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-indigo-700 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Website
            </button>
            <div className="flex items-center gap-2 text-xs font-medium text-indigo-700">
              <ShieldCheck className="w-4 h-4" />
              <span>Administrator Workspace</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Admin Control Console
            </h1>
            <p className="text-sm text-slate-600">{user.email}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={enrollments.length === 0}
              onClick={() => openCreateAssessmentModal()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Assign Assessment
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

        {bannerError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{bannerError}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="text-rose-600 hover:text-rose-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div
          role="tablist"
          aria-label="Administrator console sections"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-white p-1 border border-slate-200"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'admissions'}
            onClick={() => setActiveTab('admissions')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'admissions'
                ? 'bg-indigo-600 text-white font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            Admissions ({enrollments.length})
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
            <Video className="w-4 h-4" />
            Demo Classes ({demoRequests.length})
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
            <CalendarClock className="w-4 h-4" />
            Mock Interviews ({mockInterviews.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'assessments'}
            onClick={() => setActiveTab('assessments')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'assessments'
                ? 'bg-indigo-600 text-white font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            Assessments ({assessments.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'students'}
            onClick={() => setActiveTab('students')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'students'
                ? 'bg-indigo-600 text-white font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4" />
            Accounts
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'access'}
            onClick={() => setActiveTab('access')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'access'
                ? 'bg-indigo-600 text-white font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            Admin Access
          </button>
        </div>

        {/* TAB 1: Admissions */}
        {activeTab === 'admissions' && (
          <section className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Total</p>
                <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
                  {enrollmentCounts.total}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Pending</p>
                <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-amber-600 mt-0.5 tabular-nums">
                  {enrollmentCounts.pending}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Approved</p>
                <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-emerald-600 mt-0.5 tabular-nums">
                  {enrollmentCounts.approved}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Waitlisted</p>
                <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-indigo-600 mt-0.5 tabular-nums">
                  {enrollmentCounts.waitlisted}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Cancelled</p>
                <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-slate-400 mt-0.5 tabular-nums">
                  {enrollmentCounts.cancelled}
                </p>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search student, program, phone…"
                  aria-label="Search enrollments"
                  className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="Filter by category"
                  value={trackFilter}
                  onChange={(e) => setTrackFilter(e.target.value as 'all' | TrackType)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-600 focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  <option value="software_training">Software Training</option>
                  <option value="school_tuition">School Coaching (1–10)</option>
                </select>

                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | EnrollmentStatus)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-600 focus:outline-none"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="waitlisted">Waitlisted</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              {loadingEnrollments ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Loading Firebase enrollment records…
                </div>
              ) : filteredEnrollments.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No enrollment applications found.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">Student &amp; Contact</th>
                      <th className="py-3 px-4">Program</th>
                      <th className="py-3 px-4">Batch Timing</th>
                      <th className="py-3 px-4">Mode</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEnrollments.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 align-top">
                          <p className="font-medium text-slate-900">{row.studentName}</p>
                          {row.guardianName && (
                            <p className="text-xs text-slate-500">Guardian: {row.guardianName}</p>
                          )}
                          <p className="text-xs text-slate-700 mt-0.5 font-[family-name:var(--font-mono)]">
                            {row.contactPhone}
                          </p>
                          <p className="text-xs text-slate-400">{row.contactEmail}</p>
                        </td>
                        <td className="py-3.5 px-4 align-top max-w-xs">
                          <p className="font-medium text-slate-900">{row.programTitle}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {row.subjects.join(' · ')}
                          </p>
                          {row.notes && (
                            <p className="text-xs text-sky-700 mt-1 line-clamp-2">
                              Note: {row.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <select
                            aria-label={`Batch timing for ${row.studentName}`}
                            disabled={busyId === row.id}
                            value={row.preferredBatch}
                            onChange={(e) =>
                              void updateEnrollmentField(
                                row.id,
                                { preferredBatch: e.target.value as BatchSlot },
                                'Batch timing updated.'
                              )
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-600 focus:outline-none"
                          >
                            {BATCH_SLOTS.map((slot) => (
                              <option key={slot} value={slot}>
                                {slot}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <select
                            aria-label={`Learning mode for ${row.studentName}`}
                            disabled={busyId === row.id}
                            value={row.learningMode}
                            onChange={(e) =>
                              void updateEnrollmentField(
                                row.id,
                                { learningMode: e.target.value as LearningMode },
                                'Learning mode updated.'
                              )
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-600 focus:outline-none"
                          >
                            {LEARNING_MODES.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <select
                            aria-label={`Status for ${row.studentName}`}
                            disabled={busyId === row.id}
                            value={row.status}
                            onChange={(e) =>
                              void updateEnrollmentField(
                                row.id,
                                { status: e.target.value as EnrollmentStatus },
                                `Status changed to ${e.target.value}.`
                              )
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-600 focus:outline-none"
                          >
                            <option value="pending">Pending review</option>
                            <option value="approved">Approved</option>
                            <option value="waitlisted">Waitlisted</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          {confirmDeleteEnrollmentId === row.id ? (
                            <div className="inline-flex items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteEnrollmentId(null)}
                                className="text-slate-500 hover:text-slate-900"
                              >
                                Keep
                              </button>
                              <button
                                type="button"
                                disabled={busyId === row.id}
                                onClick={() => void handleDeleteEnrollment(row.id)}
                                className="text-rose-600 font-semibold hover:text-rose-800"
                              >
                                Delete
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                title="Edit admission / fee notes"
                                onClick={() => {
                                  setEditingNotesRow(row);
                                  setNotesDraft(row.notes);
                                }}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:text-sky-700 hover:bg-sky-50"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Assign assessment"
                                onClick={() => openCreateAssessmentModal(row)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50"
                              >
                                <ClipboardList className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Delete enrollment"
                                onClick={() => setConfirmDeleteEnrollmentId(row.id)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}

        {/* TAB 2: Demo Classes */}
        {activeTab === 'demos' && (
          <section className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Total Requests</p>
                <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
                  {demoCounts.total}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">New Requests</p>
                <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-amber-600 mt-0.5 tabular-nums">
                  {demoCounts.requested}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Scheduled</p>
                <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-emerald-600 mt-0.5 tabular-nums">
                  {demoCounts.scheduled}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Completed</p>
                <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-sky-600 mt-0.5 tabular-nums">
                  {demoCounts.completed}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={demoSearch}
                  onChange={(e) => setDemoSearch(e.target.value)}
                  placeholder="Search student, program, phone…"
                  aria-label="Search demo requests"
                  className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter demo requests by status"
                value={demoFilterStatus}
                onChange={(e) =>
                  setDemoFilterStatus(e.target.value as 'all' | DemoRequestStatus)
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-600 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="requested">Requested</option>
                <option value="scheduled">Scheduled</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              {loadingDemos ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Loading demo class requests…
                </div>
              ) : filteredDemos.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No demo class requests found. Students can request a demo once their enrollment is
                  approved.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">Student &amp; Contact</th>
                      <th className="py-3 px-4">Program &amp; Notes</th>
                      <th className="py-3 px-4">Preferred Slot</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDemos.map((demo) => (
                      <tr key={demo.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 align-top">
                          <p className="font-medium text-slate-900">{demo.studentName}</p>
                          <p className="text-xs text-slate-700 mt-0.5 font-[family-name:var(--font-mono)]">
                            {demo.contactPhone}
                          </p>
                          <p className="text-xs text-slate-400">{demo.contactEmail}</p>
                        </td>
                        <td className="py-3.5 px-4 align-top max-w-xs">
                          <p className="font-medium text-slate-900">{demo.programTitle}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{demo.learningMode}</p>
                          {demo.topicNote && (
                            <p className="text-xs text-sky-700 mt-1 line-clamp-2">
                              Student: {demo.topicNote}
                            </p>
                          )}
                          {demo.adminNote && (
                            <p className="text-xs text-emerald-700 mt-1 line-clamp-2">
                              Reply: {demo.adminNote}
                            </p>
                          )}
                          {demo.meetingLink && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="font-[family-name:var(--font-mono)] text-sky-700 truncate max-w-[200px]">
                                {demo.meetingLink.replace('https://', '')}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyMeetLink(demo.meetingLink!)}
                                className="inline-flex items-center gap-0.5 text-slate-500 hover:text-sky-700"
                                title="Copy Google Meet link"
                              >
                                <Copy className="w-3 h-3" />
                                Copy
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 align-top whitespace-nowrap">
                          <p className="font-[family-name:var(--font-mono)] text-xs font-medium text-slate-900">
                            {demo.preferredDate}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">{demo.preferredTimeSlot}</p>
                          {demo.status === 'scheduled' && demo.meetingLink && (() => {
                            const js = getDemoJoinState(
                              demo.preferredDate,
                              demo.preferredTimeSlot,
                              nowMs
                            );
                            return (
                              <a
                                href={demo.meetingLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`mt-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                  js.canJoinNow
                                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                    : 'bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100'
                                }`}
                              >
                                <ExternalLink className="w-3 h-3" />
                                {js.canJoinNow ? 'Join Meet Now' : 'Host Meet Room'}
                              </a>
                            );
                          })()}
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <select
                            aria-label={`Demo status for ${demo.studentName}`}
                            disabled={busyId === demo.id}
                            value={demo.status}
                            onChange={(e) =>
                              void updateDemoStatusQuick(
                                demo,
                                e.target.value as DemoRequestStatus
                              )
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-600 focus:outline-none"
                          >
                            <option value="requested">Requested</option>
                            <option value="scheduled">Scheduled</option>
                            <option value="completed">Completed</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          {confirmDeleteDemoId === demo.id ? (
                            <div className="inline-flex items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDemoId(null)}
                                className="text-slate-500 hover:text-slate-900"
                              >
                                Keep
                              </button>
                              <button
                                type="button"
                                disabled={busyId === demo.id}
                                onClick={() => void handleDeleteDemo(demo.id)}
                                className="text-rose-600 font-semibold hover:text-rose-800"
                              >
                                Delete
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openScheduleDemoModal(demo)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-emerald-700 hover:border-emerald-400 hover:bg-emerald-50 transition-colors"
                              >
                                Schedule / Reply
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete demo request for ${demo.studentName}`}
                                onClick={() => setConfirmDeleteDemoId(demo.id)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}

        {/* TAB 3: Assessments */}
        {activeTab === 'assessments' && (
          <section className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Total Activities</p>
                <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
                  {assessmentCounts.total}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Assigned / Active</p>
                <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-sky-600 mt-0.5 tabular-nums">
                  {assessmentCounts.assigned + assessmentCounts.in_progress}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Awaiting Grade</p>
                <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-amber-600 mt-0.5 tabular-nums">
                  {assessmentCounts.submitted}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Graded</p>
                <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-emerald-600 mt-0.5 tabular-nums">
                  {assessmentCounts.graded}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={assessSearch}
                  onChange={(e) => setAssessSearch(e.target.value)}
                  placeholder="Search student, assessment…"
                  aria-label="Search assessments"
                  className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <select
                  aria-label="Filter assessments by status"
                  value={assessFilterStatus}
                  onChange={(e) =>
                    setAssessFilterStatus(e.target.value as 'all' | AssessmentStatus)
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-600 focus:outline-none"
                >
                  <option value="all">All Statuses</option>
                  {ASSESSMENT_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={enrollments.length === 0}
                  onClick={() => openCreateAssessmentModal()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Activity
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              {loadingAssessments ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Loading student assessments…
                </div>
              ) : filteredAssessments.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-sm text-slate-500">
                    {enrollments.length === 0
                      ? 'Assign quizzes, labs, and mock exams once a student submits an enrollment.'
                      : 'No assessments match the current filter.'}
                  </p>
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">Student &amp; Program</th>
                      <th className="py-3 px-4">Activity</th>
                      <th className="py-3 px-4">Due</th>
                      <th className="py-3 px-4 text-right">Score</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAssessments.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 align-top">
                          <p className="font-medium text-slate-900">{item.studentName}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{item.programTitle}</p>
                        </td>
                        <td className="py-3.5 px-4 align-top max-w-xs">
                          <p className="font-medium text-slate-900">{item.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{item.activityType}</p>
                          {item.studentNote && (
                            <p className="text-xs text-sky-700 mt-1">
                              Student note: {item.studentNote}
                            </p>
                          )}
                          {item.remarks && (
                            <p className="text-xs text-slate-600 mt-1">Feedback: {item.remarks}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 align-top font-[family-name:var(--font-mono)] text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {item.dueDate}
                        </td>
                        <td className="py-3.5 px-4 align-top text-right font-[family-name:var(--font-mono)] text-sm text-slate-900 tabular-nums whitespace-nowrap">
                          {item.status === 'graded'
                            ? `${item.score} / ${item.maxScore}`
                            : `— / ${item.maxScore}`}
                        </td>
                        <td className="py-3.5 px-4 align-top text-xs font-semibold">
                          <span
                            className={
                              item.status === 'graded'
                                ? 'text-emerald-700'
                                : item.status === 'submitted'
                                  ? 'text-amber-700'
                                  : item.status === 'in_progress'
                                    ? 'text-sky-700'
                                    : 'text-slate-600'
                            }
                          >
                            {ASSESSMENT_STATUSES.find((s) => s.value === item.status)?.label ??
                              item.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          {confirmDeleteAssessId === item.id ? (
                            <div className="inline-flex items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAssessId(null)}
                                className="text-slate-500 hover:text-slate-900"
                              >
                                Keep
                              </button>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => void handleDeleteAssessment(item.id)}
                                className="text-rose-600 font-semibold hover:text-rose-800"
                              >
                                Delete
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditAssessmentModal(item)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-indigo-700 hover:border-indigo-400 hover:bg-indigo-50 transition-colors"
                              >
                                Grade / Edit
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete assessment ${item.title}`}
                                onClick={() => setConfirmDeleteAssessId(item.id)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}

        {/* TAB 3: Accounts */}
        {activeTab === 'students' && (
          <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            {loadingUsers ? (
              <div className="p-10 text-center text-sm text-slate-500">
                Loading registered accounts…
              </div>
            ) : usersList.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No registered student accounts yet.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Verified Email</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4 text-right">Enrollments</th>
                    <th className="py-3 px-4 text-right">Assessments</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usersList.map((acct) => {
                    const enrCount = enrollments.filter((e) => e.userId === acct.uid).length;
                    const asCount = assessments.filter(
                      (a) => a.studentUserId === acct.uid
                    ).length;
                    return (
                      <tr key={acct.uid} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 font-medium text-slate-900">
                          {acct.displayName}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">{acct.email}</td>
                        <td className="py-3.5 px-4 font-[family-name:var(--font-mono)] text-xs text-slate-600">
                          {acct.phone || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right font-[family-name:var(--font-mono)] text-slate-900 tabular-nums">
                          {enrCount}
                        </td>
                        <td className="py-3.5 px-4 text-right font-[family-name:var(--font-mono)] text-slate-900 tabular-nums">
                          {asCount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        )}
        {/* TAB: Mock Interviews */}
        {activeTab === 'mocks' && (
          <AdminMockInterviewsPanel
            adminUid={user.uid}
            adminEmail={user.email}
            enrollments={enrollments}
            mockInterviews={mockInterviews}
            loading={loadingMocks}
            nowMs={nowMs}
            onNotify={onNotify}
            onError={setBannerError}
          />
        )}
        {/* TAB 5: Admin Access */}
        {activeTab === 'access' && (
          <AdminAccessPanel
            onNotify={onNotify}
            onAccessTransferredOut={onBackHome}
          />
        )}
      </div>

      {/* Modal: Admission Notes */}
      {editingNotesRow && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingNotesRow(null);
          }}
        >
          <form
            onSubmit={handleSaveNotes}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                Notes · {editingNotesRow.studentName}
              </h2>
              <button
                type="button"
                onClick={() => setEditingNotesRow(null)}
                className="text-slate-400 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Record negotiated fee details, counseling summary, or batch remarks.
            </p>
            <textarea
              rows={4}
              maxLength={400}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none resize-none"
            />
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="tabular-nums">{notesDraft.length}/400</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingNotesRow(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === editingNotesRow.id}
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50"
                >
                  Save Notes
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Assign / Grade Assessment */}
      {assessModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAssessModalOpen(false);
          }}
        >
          <form
            onSubmit={handleSaveAssessment}
            className="my-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingAssessment ? 'Grade / Edit Assessment' : 'Assign Assessment'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingAssessment
                    ? `${editingAssessment.studentName} · ${editingAssessment.programTitle}`
                    : 'Students see assigned tasks and grades in their portal.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssessModalOpen(false)}
                className="text-slate-400 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {assessFormError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{assessFormError}</span>
              </div>
            )}

            {!editingAssessment && (
              <div className="space-y-1.5">
                <label
                  htmlFor="assess-student"
                  className="block text-xs font-medium text-slate-700"
                >
                  Enrolled Student *
                </label>
                <select
                  id="assess-student"
                  required
                  value={targetEnrollmentId}
                  onChange={(e) => setTargetEnrollmentId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                >
                  {enrollments.map((enr) => (
                    <option key={enr.id} value={enr.id}>
                      {enr.studentName} — {enr.programTitle} ({enr.status})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="assess-title" className="block text-xs font-medium text-slate-700">
                Activity Title *
              </label>
              <input
                id="assess-title"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={assessTitle}
                onChange={(e) => setAssessTitle(e.target.value)}
                placeholder="e.g. Python Functions Lab"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="assess-type" className="block text-xs font-medium text-slate-700">
                  Type
                </label>
                <select
                  id="assess-type"
                  value={assessType}
                  onChange={(e) => setAssessType(e.target.value as AssessmentActivityType)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                >
                  {ACTIVITY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="assess-due" className="block text-xs font-medium text-slate-700">
                  Due Date *
                </label>
                <input
                  id="assess-due"
                  type="date"
                  required
                  value={assessDueDate}
                  onChange={(e) => setAssessDueDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 font-[family-name:var(--font-mono)] focus:border-indigo-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="assess-score" className="block text-xs font-medium text-slate-700">
                  Score
                </label>
                <input
                  id="assess-score"
                  type="number"
                  min={0}
                  max={1000}
                  step="any"
                  value={assessScore}
                  onChange={(e) => setAssessScore(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-[family-name:var(--font-mono)] focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="assess-max" className="block text-xs font-medium text-slate-700">
                  Max Score
                </label>
                <input
                  id="assess-max"
                  type="number"
                  min={1}
                  max={1000}
                  step="any"
                  value={assessMaxScore}
                  onChange={(e) => setAssessMaxScore(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-[family-name:var(--font-mono)] focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="assess-status"
                  className="block text-xs font-medium text-slate-700"
                >
                  Status
                </label>
                <select
                  id="assess-status"
                  value={assessStatus}
                  onChange={(e) => setAssessStatus(e.target.value as AssessmentStatus)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                >
                  {ASSESSMENT_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="assess-remarks" className="font-medium text-slate-700">
                  Mentor Feedback
                </label>
                <span className="text-slate-400 tabular-nums">{assessRemarks.length}/500</span>
              </div>
              <textarea
                id="assess-remarks"
                rows={3}
                maxLength={500}
                value={assessRemarks}
                onChange={(e) => setAssessRemarks(e.target.value)}
                placeholder="Performance notes or next revision steps…"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setAssessModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAssessment}
                className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
              >
                {savingAssessment
                  ? 'Saving…'
                  : editingAssessment
                    ? 'Save Grade'
                    : 'Assign Activity'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Modal: Schedule / Reply to Demo Class */}
      {editingDemoRow && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingDemoRow(null);
          }}
        >
          <form
            onSubmit={handleSaveDemoSchedule}
            className="my-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Schedule Demo · {editingDemoRow.studentName}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{editingDemoRow.programTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDemoRow(null)}
                className="text-slate-400 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editingDemoRow.topicNote && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                <span className="font-medium text-slate-800">Student topic note: </span>
                {editingDemoRow.topicNote}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="admin-demo-date" className="block text-xs font-medium text-slate-700">
                  Confirmed Date *
                </label>
                <input
                  id="admin-demo-date"
                  type="date"
                  required
                  value={demoDateDraft}
                  onChange={(e) => setDemoDateDraft(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-[family-name:var(--font-mono)] focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="admin-demo-status" className="block text-xs font-medium text-slate-700">
                  Status
                </label>
                <select
                  id="admin-demo-status"
                  value={demoStatusDraft}
                  onChange={(e) => {
                    setDemoStatusDraft(e.target.value as DemoRequestStatus);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="requested">Requested</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="admin-demo-slot" className="block text-xs font-medium text-slate-700">
                  Time Slot
                </label>
                <select
                  id="admin-demo-slot"
                  value={demoSlotDraft}
                  onChange={(e) => setDemoSlotDraft(e.target.value as BatchSlot)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  {BATCH_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="admin-demo-mode" className="block text-xs font-medium text-slate-700">
                  Mode
                </label>
                <select
                  id="admin-demo-mode"
                  value={demoModeDraft}
                  onChange={(e) => setDemoModeDraft(e.target.value as LearningMode)}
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
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label htmlFor="admin-demo-meet" className="font-medium text-slate-700">
                  Google Meet Link
                </label>
                <div className="flex items-center gap-2.5">
                  <a
                    href="https://meet.google.com/new"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 hover:underline font-medium"
                  >
                    <ExternalLink className="w-3 h-3" />
                    meet.google.com/new
                  </a>
                  {demoMeetLinkDraft && (
                    <button
                      type="button"
                      onClick={() => void handleCopyMeetLink(demoMeetLinkDraft)}
                      className="inline-flex items-center gap-1 text-sky-700 hover:text-sky-900 font-medium"
                    >
                      <Copy className="w-3 h-3" />
                      Copy
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={creatingDemoMeet || busyId === editingDemoRow.id}
                    onClick={() => void handleCreateDemoMeet()}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 font-semibold transition-colors"
                  >
                    <RefreshCw className={`w-3 h-3 ${creatingDemoMeet ? 'animate-spin' : ''}`} />
                    {creatingDemoMeet ? 'Creating…' : 'Create Real Meet'}
                  </button>
                </div>
              </div>
              <input
                id="admin-demo-meet"
                type="url"
                maxLength={160}
                value={demoMeetLinkDraft}
                onChange={(e) => setDemoMeetLinkDraft(e.target.value)}
                placeholder="Click Create Real Meet or leave blank to auto-create on save"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-[family-name:var(--font-mono)] text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
              <p className="text-[11px] text-slate-500">
                You start as host; students ask to join and wait for your approval.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="admin-demo-note" className="font-medium text-slate-700">
                  Mentor / Classroom Note
                </label>
                <span className="text-slate-400 tabular-nums">{demoAdminNoteDraft.length}/400</span>
              </div>
              <textarea
                id="admin-demo-note"
                rows={3}
                maxLength={400}
                value={demoAdminNoteDraft}
                onChange={(e) => setDemoAdminNoteDraft(e.target.value)}
                placeholder="e.g. Mentor: Raghavendra Nair · Preparation tips or room number…"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setEditingDemoRow(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === editingDemoRow.id}
                className="px-5 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                {busyId === editingDemoRow.id ? 'Saving…' : 'Save Demo Update'}
              </button>
            </div>
          </form>
        </div>
      )}

      <PortalNoticeModal
        notices={popupNotices}
        onDismissCurrent={() => setPopupNotices((prev) => prev.slice(1))}
        onDismissAll={() => setPopupNotices([])}
        onViewAssessments={() => setActiveTab('assessments')}
      />
    </main>
  );
}
