import { Timestamp } from 'firebase/firestore';

export type TrackType = 'software_training' | 'school_tuition';
export type EnrollmentStatus = 'pending' | 'approved' | 'waitlisted' | 'cancelled';
export type BoardOption = 'CBSE' | 'ICSE' | 'State Board' | 'Not Applicable';
export type LearningMode = 'Live Online' | 'In-Center Classroom' | 'Hybrid';
export type BatchSlot =
  | 'Morning (7:00–9:00 AM)'
  | 'After-School (3:30–5:30 PM)'
  | 'Evening (6:00–8:00 PM)'
  | 'Weekend (Sat–Sun)';

export type CourseLevel = 'Beginner' | 'Intermediate' | 'Career Track';
export type GradeBandId = 'primary' | 'middle' | 'high';

export interface SoftwareCourse {
  id: string;
  title: string;
  shortCode: string;
  level: CourseLevel;
  durationWeeks: number;
  hoursPerWeek: number;
  monthlyFee: number;
  accent: 'cyan' | 'indigo' | 'emerald' | 'amber';
  summary: string;
  outcome: string;
  syllabus: string[];
  recommendedModules: string[];
}

export interface TuitionBand {
  id: GradeBandId;
  label: string;
  rangeLabel: string;
  grades: string[];
  baseMonthlyFee: number;
  perExtraSubjectFee: number;
  batchSize: number;
  summary: string;
  focusPoints: string[];
  availableSubjects: string[];
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  role: 'student';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Enrollment {
  id: string;
  userId: string;
  trackType: TrackType;
  programId: string;
  programTitle: string;
  studentName: string;
  guardianName: string;
  contactEmail: string;
  contactPhone: string;
  gradeLevel: string;
  board: BoardOption;
  subjects: string[];
  preferredBatch: BatchSlot;
  learningMode: LearningMode;
  monthlyFee: number;
  notes: string;
  status: EnrollmentStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface EnrollmentPrefill {
  trackType: TrackType;
  programId: string;
  programTitle: string;
  gradeLevel?: string;
  board?: BoardOption;
  subjects?: string[];
  preferredBatch?: BatchSlot;
  learningMode?: LearningMode;
  monthlyFee: number;
}

export type AssessmentActivityType =
  | 'Quiz'
  | 'Assignment'
  | 'Project Review'
  | 'Mock Exam'
  | 'Lab Activity';

export type AssessmentStatus = 'assigned' | 'in_progress' | 'submitted' | 'graded';

export interface Assessment {
  id: string;
  studentUserId: string;
  enrollmentId: string;
  studentName: string;
  programTitle: string;
  trackType: TrackType;
  title: string;
  activityType: AssessmentActivityType;
  dueDate: string;
  score: number;
  maxScore: number;
  status: AssessmentStatus;
  remarks: string;
  studentNote: string;
  assignedBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type DemoRequestStatus = 'requested' | 'scheduled' | 'completed' | 'cancelled';

export interface DemoRequest {
  id: string;
  studentUserId: string;
  enrollmentId: string;
  studentName: string;
  contactPhone: string;
  contactEmail: string;
  programTitle: string;
  trackType: TrackType;
  preferredDate: string;
  preferredTimeSlot: BatchSlot;
  learningMode: LearningMode;
  topicNote: string;
  status: DemoRequestStatus;
  adminNote: string;
  meetingLink?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type MockInterviewRound =
  | 'Technical Coding'
  | 'DSA & Problem Solving'
  | 'System & Project Review'
  | 'QA / Automation'
  | 'HR & Behavioral';

export type MockInterviewStatus = 'scheduled' | 'completed' | 'cancelled';

export interface MockInterview {
  id: string;
  studentUserId: string;
  enrollmentId: string;
  studentName: string;
  contactEmail: string;
  programTitle: string;
  title: string;
  roundType: MockInterviewRound;
  interviewerName: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:MM (24h)
  durationMinutes: number;
  meetingLink: string;
  notes: string;
  status: MockInterviewStatus;
  scheduledBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AdminEmailRecord {
  email: string;
  label: string;
  addedByUid: string;
  addedByEmail: string;
  createdAt: Timestamp | null;
}

export interface AdminConfig {
  primaryAdminEmail: string;
  updatedByUid: string;
  updatedByEmail: string;
  updatedAt: Timestamp | null;
}
