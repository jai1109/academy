import { Award, CheckCircle2, Send, Video, X } from 'lucide-react';

export interface PortalPopupNotice {
  id: string;
  kind: 'submitted' | 'graded' | 'demo_scheduled' | 'mock_scheduled';
  heading: string;
  title: string;
  subtitle: string;
  scoreText?: string;
  meetLink?: string;
  detail?: string;
}

interface PortalNoticeModalProps {
  notices: PortalPopupNotice[];
  onDismissCurrent: () => void;
  onDismissAll: () => void;
  onViewAssessments: () => void;
  onViewDemos?: () => void;
  onViewMocks?: () => void;
}

export function PortalNoticeModal({
  notices,
  onDismissCurrent,
  onDismissAll,
  onViewAssessments,
  onViewDemos,
  onViewMocks,
}: PortalNoticeModalProps) {
  const current = notices[0];
  if (!current) return null;

  const isGraded = current.kind === 'graded';
  const isDemoScheduled = current.kind === 'demo_scheduled';
  const isMockScheduled = current.kind === 'mock_scheduled';

  const iconContainerClass = isMockScheduled
    ? 'bg-indigo-100 text-indigo-700'
    : isDemoScheduled || isGraded
      ? 'bg-emerald-100 text-emerald-700'
      : 'bg-sky-100 text-sky-700';

  const eyebrowClass = isMockScheduled
    ? 'text-indigo-700'
    : isDemoScheduled || isGraded
      ? 'text-emerald-700'
      : 'text-sky-700';

  const eyebrowLabel = isMockScheduled
    ? 'Mock Interview Scheduled'
    : isDemoScheduled
      ? 'Demo Class Notification'
      : isGraded
        ? 'Grade Notification'
        : 'Submission Notification';

  const primaryButtonClass = isMockScheduled
    ? 'bg-indigo-600 hover:bg-indigo-700'
    : isDemoScheduled || isGraded
      ? 'bg-emerald-600 hover:bg-emerald-700'
      : 'bg-sky-600 hover:bg-sky-700';

  const primaryButtonLabel =
    isMockScheduled && onViewMocks
      ? 'View Mock Interviews'
      : isDemoScheduled && onViewDemos
        ? 'View Demo Classes'
        : 'View Assessments';

  const handlePrimaryAction = () => {
    if (isMockScheduled && onViewMocks) {
      onViewMocks();
    } else if (isDemoScheduled && onViewDemos) {
      onViewDemos();
    } else {
      onViewAssessments();
    }
    onDismissAll();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="portal-notice-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismissCurrent();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white/95 backdrop-blur-md p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`inline-flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${iconContainerClass}`}
            >
              {isDemoScheduled || isMockScheduled ? (
                <Video className="w-5 h-5" />
              ) : isGraded ? (
                <Award className="w-5 h-5" />
              ) : (
                <Send className="w-5 h-5" />
              )}
            </div>
            <div>
              <p className={`text-xs font-semibold uppercase tracking-wide ${eyebrowClass}`}>
                {eyebrowLabel}
              </p>
              <h2
                id="portal-notice-heading"
                className="text-lg font-bold text-slate-900 leading-snug"
              >
                {current.heading}
              </h2>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close notification"
            onClick={onDismissCurrent}
            className="text-slate-400 hover:text-slate-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-4 space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-semibold text-slate-900">{current.title}</p>
            {current.scoreText && (
              <span className="inline-flex items-center gap-1 font-[family-name:var(--font-mono)] text-sm font-bold text-emerald-700 tabular-nums shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {current.scoreText}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600">{current.subtitle}</p>
          {current.meetLink && (
            <div className="border-t border-slate-200/80 pt-2 space-y-1">
              <p className="text-[11px] font-medium text-sky-800">Google Meet Link</p>
              <p className="font-[family-name:var(--font-mono)] text-[11px] text-slate-700 break-all">
                {current.meetLink}
              </p>
            </div>
          )}
          {current.detail && (
            <p className="border-t border-slate-200/80 pt-2 text-xs text-slate-700 leading-relaxed">
              {current.detail}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {notices.length > 1 ? (
            <button
              type="button"
              onClick={onDismissAll}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Dismiss all ({notices.length})
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDismissCurrent}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {notices.length > 1 ? 'Next' : 'Dismiss'}
            </button>
            <button
              type="button"
              onClick={handlePrimaryAction}
              className={`px-4 py-2 rounded-lg text-xs font-semibold text-white transition-colors ${primaryButtonClass}`}
            >
              {primaryButtonLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
