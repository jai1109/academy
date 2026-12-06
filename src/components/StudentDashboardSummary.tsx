import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  BookOpen,
  CalendarClock,
  ClipboardList,
  ChevronRight,
  ExternalLink,
  Video,
} from 'lucide-react';
import { formatTime12h, getScheduledTimeJoinState } from '../utils/demoMeet';
import type { Assessment, DemoRequest, Enrollment, MockInterview } from '../types/academy';

interface StudentDashboardSummaryProps {
  enrollments: Enrollment[];
  assessments: Assessment[];
  demoRequests: DemoRequest[];
  mockInterviews: MockInterview[];
  nowMs: number;
  loading: boolean;
  onSelectTab: (tab: 'enrollments' | 'demos' | 'mocks' | 'assessments') => void;
}

interface TooltipDatum {
  name?: string;
  value?: number;
  payload?: {
    fullTitle?: string;
    detail?: string;
    color?: string;
  };
}

function ChartTooltip({
  active,
  payload,
  unit = '',
}: {
  active?: boolean;
  payload?: TooltipDatum[];
  unit?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  const label = item.payload?.fullTitle || item.name || '';
  const detail = item.payload?.detail;
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 backdrop-blur-md px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-slate-900">{label}</p>
      <p className="font-[family-name:var(--font-mono)] text-slate-700 mt-0.5 tabular-nums">
        {item.value}
        {unit}
      </p>
      {detail && <p className="text-[11px] text-slate-500 mt-0.5">{detail}</p>}
    </div>
  );
}

const ASSESSMENT_COLORS = {
  assigned: '#D97706', // amber-600
  in_progress: '#4F46E5', // indigo-600
  submitted: '#0284C7', // sky-600
  graded: '#059669', // emerald-600
} as const;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function isMockInterviewLike(text: string): boolean {
  return /mock|interview/i.test(text);
}

export function StudentDashboardSummary({
  enrollments,
  assessments,
  demoRequests,
  mockInterviews,
  nowMs,
  loading,
  onSelectTab,
}: StudentDashboardSummaryProps) {
  const [chartView, setChartView] = useState<'categories' | 'scores'>('categories');

  const stats = useMemo(() => {
    const today = todayIso();

    const activeEnrollments = enrollments.filter((e) => e.status !== 'cancelled');
    const approvedCount = enrollments.filter((e) => e.status === 'approved').length;
    const pendingEnrollmentCount = enrollments.filter((e) => e.status === 'pending').length;
    const waitlistedEnrollmentCount = enrollments.filter((e) => e.status === 'waitlisted').length;

    const assignedCount = assessments.filter((a) => a.status === 'assigned').length;
    const inProgressCount = assessments.filter((a) => a.status === 'in_progress').length;
    const submittedCount = assessments.filter((a) => a.status === 'submitted').length;
    const gradedItems = assessments.filter((a) => a.status === 'graded' && a.maxScore > 0);
    const pendingAssessments = assignedCount + inProgressCount;

    const avgScorePct =
      gradedItems.length > 0
        ? Math.round(
            gradedItems.reduce((sum, a) => sum + (a.score / a.maxScore) * 100, 0) /
              gradedItems.length
          )
        : null;

    // Admin-scheduled Google Meet mock interviews (upcoming or today)
    const upcomingScheduledMocks = mockInterviews
      .filter((m) => m.status === 'scheduled' && m.scheduledDate >= today)
      .sort((a, b) =>
        `${a.scheduledDate}T${a.scheduledTime}`.localeCompare(
          `${b.scheduledDate}T${b.scheduledTime}`
        )
      );

    // Also include any scheduled/requested demo classes or mock assessments
    const upcomingDemos = demoRequests.filter(
      (d) =>
        (d.status === 'scheduled' || d.status === 'requested') &&
        d.preferredDate >= today
    );
    const upcomingMockAssessments = assessments.filter(
      (a) =>
        (a.status === 'assigned' || a.status === 'in_progress') &&
        a.dueDate >= today &&
        (a.activityType === 'Mock Exam' ||
          isMockInterviewLike(a.title) ||
          isMockInterviewLike(a.programTitle))
    );

    const upcomingMockCount = upcomingScheduledMocks.length;
    const upcomingSessionsTotal =
      upcomingScheduledMocks.length + upcomingDemos.length + upcomingMockAssessments.length;

    const nextMock = upcomingScheduledMocks[0] ?? null;
    const nextSessionLabel = nextMock
      ? `Next: ${nextMock.scheduledDate} · ${formatTime12h(nextMock.scheduledTime)}`
      : null;

    const completionPct =
      assessments.length > 0
        ? Math.round(((submittedCount + gradedItems.length) / assessments.length) * 100)
        : 0;

    const donutData = [
      {
        name: 'Graded',
        value: gradedItems.length,
        color: ASSESSMENT_COLORS.graded,
        dotClass: 'bg-emerald-600',
        detail: 'Completed & reviewed',
      },
      {
        name: 'Submitted',
        value: submittedCount,
        color: ASSESSMENT_COLORS.submitted,
        dotClass: 'bg-sky-600',
        detail: 'Awaiting mentor grade',
      },
      {
        name: 'In Progress',
        value: inProgressCount,
        color: ASSESSMENT_COLORS.in_progress,
        dotClass: 'bg-indigo-600',
        detail: 'Currently active',
      },
      {
        name: 'Assigned',
        value: assignedCount,
        color: ASSESSMENT_COLORS.assigned,
        dotClass: 'bg-amber-600',
        detail: 'Ready to start',
      },
    ];

    const nonZeroDonut = donutData.filter((d) => d.value > 0);

    const scoreBarData = gradedItems
      .slice(0, 6)
      .reverse()
      .map((item) => {
        const pct = Math.round((item.score / item.maxScore) * 100);
        const shortName =
          item.title.length > 14 ? `${item.title.slice(0, 12).trimEnd()}…` : item.title;
        return {
          name: shortName,
          fullTitle: item.title,
          value: pct,
          color: pct >= 75 ? '#059669' : pct >= 50 ? '#0284C7' : '#D97706',
          detail: `${item.score} / ${item.maxScore} · ${item.programTitle}`,
        };
      });

    const enrollmentChartData = [
      {
        name: 'Approved',
        fullTitle: 'Approved Enrollments',
        value: approvedCount,
        color: '#059669',
        dotClass: 'bg-emerald-600',
        detail: 'Active & demo-eligible',
      },
      {
        name: 'Pending',
        fullTitle: 'Pending Review',
        value: pendingEnrollmentCount,
        color: '#0284C7',
        dotClass: 'bg-sky-600',
        detail: 'Awaiting admission approval',
      },
      {
        name: 'Waitlisted',
        fullTitle: 'Waitlisted',
        value: waitlistedEnrollmentCount,
        color: '#D97706',
        dotClass: 'bg-amber-600',
        detail: 'Queued for next batch',
      },
    ];
    const nonZeroEnrollmentDonut = enrollmentChartData.filter((d) => d.value > 0);

    const assessmentCategoryData = [
      {
        name: 'Asgn',
        fullTitle: 'Assigned',
        value: assignedCount,
        color: ASSESSMENT_COLORS.assigned,
        detail: 'Ready to start',
      },
      {
        name: 'Active',
        fullTitle: 'In Progress',
        value: inProgressCount,
        color: ASSESSMENT_COLORS.in_progress,
        detail: 'Currently active',
      },
      {
        name: 'Subm',
        fullTitle: 'Submitted',
        value: submittedCount,
        color: ASSESSMENT_COLORS.submitted,
        detail: 'Awaiting mentor grade',
      },
      {
        name: 'Graded',
        fullTitle: 'Graded',
        value: gradedItems.length,
        color: ASSESSMENT_COLORS.graded,
        detail: 'Completed & reviewed',
      },
    ];

    const scheduledMocksTotal = mockInterviews.filter((m) => m.status === 'scheduled').length;
    const completedMocksTotal = mockInterviews.filter((m) => m.status === 'completed').length;
    const cancelledMocksTotal = mockInterviews.filter((m) => m.status === 'cancelled').length;
    const mockCategoryData = [
      {
        name: 'Scheduled',
        fullTitle: 'Scheduled Mock Interviews',
        value: scheduledMocksTotal,
        color: '#4F46E5',
        detail: `${upcomingMockCount} upcoming`,
      },
      {
        name: 'Completed',
        fullTitle: 'Completed Mock Interviews',
        value: completedMocksTotal,
        color: '#059669',
        detail: 'Finished sessions',
      },
      {
        name: 'Cancelled',
        fullTitle: 'Cancelled Mock Interviews',
        value: cancelledMocksTotal,
        color: '#94A3B8',
        detail: 'Cancelled sessions',
      },
    ];

    const requestedDemosTotal = demoRequests.filter((d) => d.status === 'requested').length;
    const scheduledDemosTotal = demoRequests.filter((d) => d.status === 'scheduled').length;
    const completedDemosTotal = demoRequests.filter((d) => d.status === 'completed').length;
    const demoCategoryData = [
      {
        name: 'Req',
        fullTitle: 'Requested Demos',
        value: requestedDemosTotal,
        color: '#D97706',
        detail: 'Awaiting time slot',
      },
      {
        name: 'Sched',
        fullTitle: 'Scheduled Demos',
        value: scheduledDemosTotal,
        color: '#0D9488',
        detail: 'Google Meet confirmed',
      },
      {
        name: 'Done',
        fullTitle: 'Completed Demos',
        value: completedDemosTotal,
        color: '#059669',
        detail: 'Attended demo classes',
      },
    ];

    return {
      activeEnrollmentsCount: activeEnrollments.length,
      approvedCount,
      pendingEnrollmentCount,
      pendingAssessments,
      submittedCount,
      gradedCount: gradedItems.length,
      totalAssessments: assessments.length,
      avgScorePct,
      upcomingMockCount,
      upcomingScheduledMocks,
      upcomingDemosCount: upcomingDemos.length,
      upcomingMockAssessmentsCount: upcomingMockAssessments.length,
      totalMocks: mockInterviews.length,
      totalDemos: demoRequests.length,
      nextSessionLabel,
      completionPct,
      donutData,
      nonZeroDonut,
      scoreBarData,
      enrollmentChartData,
      nonZeroEnrollmentDonut,
      assessmentCategoryData,
      mockCategoryData,
      demoCategoryData,
      upcomingSessionsTotal,
    };
  }, [enrollments, assessments, demoRequests, mockInterviews]);

  const activeChart = chartView;

  if (loading) {
    return (
      <section aria-label="Student dashboard summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-28 rounded-2xl border border-white/70 bg-white/75 backdrop-blur-md p-5 animate-pulse"
          />
        ))}
      </section>
    );
  }

  return (
    <section aria-label="Student dashboard summary" className="space-y-5">
      {/* Quick Stat KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onSelectTab('enrollments')}
          className="group text-left rounded-2xl border border-white/70 bg-white/80 backdrop-blur-md p-5 shadow-sm hover:border-sky-300 transition-colors flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Courses Enrolled</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
              <BookOpen className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="font-[family-name:var(--font-mono)] text-3xl font-bold text-slate-900 tabular-nums leading-none">
                {stats.activeEnrollmentsCount}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                {stats.activeEnrollmentsCount === 0
                  ? 'No active enrollments'
                  : `${stats.approvedCount} approved · ${stats.pendingEnrollmentCount} pending`}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-sky-600 transition-colors shrink-0" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('assessments')}
          className="group text-left rounded-2xl border border-white/70 bg-white/80 backdrop-blur-md p-5 shadow-sm hover:border-amber-300 transition-colors flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Pending Assessments</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <ClipboardList className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="font-[family-name:var(--font-mono)] text-3xl font-bold text-slate-900 tabular-nums leading-none">
                {stats.pendingAssessments}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                {stats.pendingAssessments === 0
                  ? stats.submittedCount > 0
                    ? `${stats.submittedCount} awaiting grade`
                    : 'All caught up'
                  : `${stats.submittedCount} submitted · ${stats.gradedCount} graded`}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-amber-600 transition-colors shrink-0" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('mocks')}
          className="group text-left rounded-2xl border border-white/70 bg-white/80 backdrop-blur-md p-5 shadow-sm hover:border-emerald-300 transition-colors flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">
              Upcoming Mock Interviews
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <CalendarClock className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="font-[family-name:var(--font-mono)] text-3xl font-bold text-slate-900 tabular-nums leading-none">
                {stats.upcomingMockCount}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                {stats.nextSessionLabel
                  ? stats.nextSessionLabel
                  : stats.upcomingDemosCount > 0
                    ? `${stats.upcomingDemosCount} demo ${stats.upcomingDemosCount === 1 ? 'session' : 'sessions'} queued`
                    : 'No mock interviews yet'}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-600 transition-colors shrink-0" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('assessments')}
          className="group text-left rounded-2xl border border-white/70 bg-white/80 backdrop-blur-md p-5 shadow-sm hover:border-indigo-300 transition-colors flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Average Score</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Award className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="font-[family-name:var(--font-mono)] text-3xl font-bold text-slate-900 tabular-nums leading-none">
                {stats.avgScorePct !== null ? `${stats.avgScorePct}%` : '—'}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                {stats.gradedCount > 0
                  ? `Across ${stats.gradedCount} graded ${stats.gradedCount === 1 ? 'item' : 'items'}`
                  : 'No graded scores yet'}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 transition-colors shrink-0" />
          </div>
        </button>
      </div>

      {/* Upcoming Mock Interviews Live Preview Strip */}
      {stats.upcomingScheduledMocks.length > 0 && (
        <div className="rounded-2xl border border-indigo-200/80 bg-white/85 backdrop-blur-md p-5 shadow-sm space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2">
              <Video className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Upcoming Mock Interviews ({stats.upcomingScheduledMocks.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('mocks')}
              className="text-xs font-semibold text-indigo-700 hover:text-indigo-900"
            >
              View all interviews
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {stats.upcomingScheduledMocks.slice(0, 2).map((mock) => {
              const joinState = getScheduledTimeJoinState(
                mock.scheduledDate,
                mock.scheduledTime,
                mock.durationMinutes,
                nowMs
              );
              return (
                <div
                  key={mock.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/50 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{mock.title}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {mock.roundType} · {mock.interviewerName}
                    </p>
                    <p className="font-[family-name:var(--font-mono)] text-[11px] text-indigo-800 mt-1">
                      {mock.scheduledDate} · {formatTime12h(mock.scheduledTime)} (
                      {mock.durationMinutes}m)
                    </p>
                  </div>
                  <div className="shrink-0">
                    {joinState.canJoinNow ? (
                      <a
                        href={mock.meetingLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Join Google Meet
                      </a>
                    ) : (
                      <a
                        href={mock.meetingLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-white text-indigo-700 text-xs font-semibold hover:bg-indigo-50 transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Meet Link
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Data Visualizations Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Donut: Assessment Status Breakdown */}
        <div className="lg:col-span-4 rounded-2xl border border-white/70 bg-white/80 backdrop-blur-md p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Assessment Progress</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Distribution of your assigned, active, submitted, and graded activities
            </p>
          </div>

          {stats.totalAssessments === 0 ? (
            <div className="flex items-center justify-center py-8 text-center">
              <div className="space-y-2">
                <div className="mx-auto h-24 w-24 rounded-full border-8 border-slate-100 flex items-center justify-center">
                  <span className="font-[family-name:var(--font-mono)] text-sm font-semibold text-slate-400">
                    0%
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Progress chart updates once assessments are assigned.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
              <div className="relative h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.nonZeroDonut}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={70}
                      paddingAngle={stats.nonZeroDonut.length > 1 ? 3 : 0}
                      strokeWidth={0}
                    >
                      {stats.nonZeroDonut.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-[family-name:var(--font-mono)] text-xl font-bold text-slate-900 tabular-nums">
                    {stats.completionPct}%
                  </span>
                  <span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                    Done
                  </span>
                </div>
              </div>

              <ul className="space-y-2.5 text-xs">
                {stats.donutData.map((item) => (
                  <li key={item.name} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-slate-700">
                      <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${item.dotClass}`} />
                      {item.name}
                    </span>
                    <span className="font-[family-name:var(--font-mono)] font-semibold text-slate-900 tabular-nums">
                      {item.value}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Separate Graphical Representations by Category / Graded Scores */}
        <div className="lg:col-span-8 rounded-2xl border border-white/70 bg-white/80 backdrop-blur-md p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {activeChart === 'scores'
                  ? 'Recent Graded Scores (%)'
                  : 'Category Visual Breakdown'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeChart === 'scores'
                  ? 'Percentage scores from your latest graded activities'
                  : 'Separate graphical view for Enrollments, Assessments, Mock Interviews, and Demos'}
              </p>
            </div>

            <div
              role="group"
              aria-label="Chart view"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-medium"
            >
              <button
                type="button"
                onClick={() => setChartView('categories')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  activeChart === 'categories'
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                By Category
              </button>
              <button
                type="button"
                onClick={() => setChartView('scores')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  activeChart === 'scores'
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Scores
              </button>
            </div>
          </div>

          {activeChart === 'scores' ? (
            stats.scoreBarData.length === 0 ? (
              <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-xs text-slate-500">
                No graded assessments yet. Switch to By Category to view each portal category chart.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.scoreBarData}
                    margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(226, 232, 240, 0.4)' }}
                      content={<ChartTooltip unit="%" />}
                    />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={42}>
                      {stats.scoreBarData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              {/* 1. Courses Enrolled — Donut Graph */}
              <div className="border-t border-slate-200/80 pt-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900">Courses Enrolled</h3>
                    <p className="text-[11px] text-slate-500">
                      {stats.activeEnrollmentsCount} active total
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectTab('enrollments')}
                    className="text-[11px] font-medium text-sky-700 hover:text-sky-900"
                  >
                    Open
                  </button>
                </div>
                <div className="grid grid-cols-2 items-center gap-2 h-28">
                  <div className="relative h-28 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={
                            stats.nonZeroEnrollmentDonut.length > 0
                              ? stats.nonZeroEnrollmentDonut
                              : [{ name: 'Empty', value: 1, color: '#E2E8F0' }]
                          }
                          dataKey="value"
                          nameKey="name"
                          innerRadius={28}
                          outerRadius={42}
                          paddingAngle={stats.nonZeroEnrollmentDonut.length > 1 ? 3 : 0}
                          strokeWidth={0}
                        >
                          {(stats.nonZeroEnrollmentDonut.length > 0
                            ? stats.nonZeroEnrollmentDonut
                            : [{ name: 'Empty', value: 1, color: '#E2E8F0' }]
                          ).map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        {stats.nonZeroEnrollmentDonut.length > 0 && (
                          <Tooltip content={<ChartTooltip />} />
                        )}
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <span className="font-[family-name:var(--font-mono)] text-sm font-bold text-slate-900 tabular-nums">
                        {stats.activeEnrollmentsCount}
                      </span>
                    </div>
                  </div>
                  <ul className="space-y-1.5 text-[11px]">
                    {stats.enrollmentChartData.map((item) => (
                      <li key={item.name} className="flex items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1.5 text-slate-600 truncate">
                          <span className={`h-2 w-2 rounded-full shrink-0 ${item.dotClass}`} />
                          {item.name}
                        </span>
                        <span className="font-[family-name:var(--font-mono)] font-semibold text-slate-900 tabular-nums">
                          {item.value}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* 2. Assessments — Vertical Bar Graph */}
              <div className="border-t border-slate-200/80 pt-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900">Assessments</h3>
                    <p className="text-[11px] text-slate-500">
                      {stats.pendingAssessments} pending · {stats.totalAssessments} total
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectTab('assessments')}
                    className="text-[11px] font-medium text-amber-700 hover:text-amber-900"
                  >
                    Open
                  </button>
                </div>
                <div className="h-28 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats.assessmentCategoryData}
                      margin={{ top: 6, right: 4, left: -26, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="2 2" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 10, fill: '#475569' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        domain={[0, (max: number) => Math.max(max, 2)]}
                        tick={{ fontSize: 10, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(226, 232, 240, 0.4)' }}
                        content={<ChartTooltip />}
                      />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={26}>
                        {stats.assessmentCategoryData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 3. Mock Interviews — Horizontal Bar Graph */}
              <div className="border-t border-slate-200/80 pt-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900">Mock Interviews</h3>
                    <p className="text-[11px] text-slate-500">
                      {stats.upcomingMockCount} upcoming · {stats.totalMocks} total
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectTab('mocks')}
                    className="text-[11px] font-medium text-indigo-700 hover:text-indigo-900"
                  >
                    Open
                  </button>
                </div>
                <div className="h-28 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats.mockCategoryData}
                      layout="vertical"
                      margin={{ top: 4, right: 12, left: 6, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="2 2" stroke="#E2E8F0" horizontal={false} />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        domain={[0, (max: number) => Math.max(max, 2)]}
                        tick={{ fontSize: 10, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={62}
                        tick={{ fontSize: 10, fill: '#475569' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(226, 232, 240, 0.4)' }}
                        content={<ChartTooltip />}
                      />
                      <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={14}>
                        {stats.mockCategoryData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 4. Demo Classes — Vertical Bar Graph */}
              <div className="border-t border-slate-200/80 pt-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900">Demo Classes</h3>
                    <p className="text-[11px] text-slate-500">
                      {stats.upcomingDemosCount} upcoming · {stats.totalDemos} total
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectTab('demos')}
                    className="text-[11px] font-medium text-teal-700 hover:text-teal-900"
                  >
                    Open
                  </button>
                </div>
                <div className="h-28 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats.demoCategoryData}
                      margin={{ top: 6, right: 4, left: -26, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="2 2" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 10, fill: '#475569' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        domain={[0, (max: number) => Math.max(max, 2)]}
                        tick={{ fontSize: 10, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(226, 232, 240, 0.4)' }}
                        content={<ChartTooltip />}
                      />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={30}>
                        {stats.demoCategoryData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
