import { ArrowRight } from 'lucide-react';
import { MENTORS, TESTIMONIALS } from '../data/catalog';

interface MentorsSectionProps {
  onEnrollClick: () => void;
}

const INITIAL_ACCENTS = {
  cyan: 'bg-sky-50 text-sky-700 border-sky-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
} as const;

export function MentorsSection({ onEnrollClick }: MentorsSectionProps) {
  return (
    <section id="mentors" className="bg-transparent py-16 lg:py-20">
      <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 space-y-12">
        <div className="max-w-xl space-y-2.5">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
            03. Mentors &amp; Outcomes
          </h2>
          <p className="text-sm sm:text-base text-slate-800 leading-relaxed">
            Software batches are led by practicing engineers and Class 1–10 tuitions by dedicated
            subject teachers.
          </p>
        </div>

        {/* Faculty Grid */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {MENTORS.map((mentor) => (
            <article
              key={mentor.name}
              className="rounded-2xl border border-white/70 bg-white/75 backdrop-blur-md shadow-sm p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border font-[family-name:var(--font-mono)] text-xs font-semibold ${INITIAL_ACCENTS[mentor.accent]}`}
                >
                  {mentor.initials}
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{mentor.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{mentor.role}</p>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">{mentor.bio}</p>
              </div>
              <p className="text-xs text-slate-500 border-t border-slate-100 pt-3">
                {mentor.experience}
              </p>
            </article>
          ))}
        </div>

        {/* Testimonials */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {TESTIMONIALS.map((item) => (
            <figure
              key={item.name}
              className="flex flex-col justify-between gap-5 rounded-2xl border border-white/70 bg-white/75 backdrop-blur-md shadow-sm p-6"
            >
              <blockquote className="text-sm sm:text-base text-slate-700 leading-relaxed">
                “{item.quote}”
              </blockquote>
              <figcaption className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{item.role}</p>
                </div>
                <span className="font-[family-name:var(--font-mono)] text-xs font-medium text-sky-700 tabular-nums">
                  {item.metric}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>

        {/* Clean CTA Banner */}
        <div
          id="enroll"
          className="rounded-2xl border border-white/70 bg-white/78 backdrop-blur-md shadow-sm p-8 sm:p-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6"
        >
          <div className="max-w-xl space-y-2">
            <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Ready to reserve your batch seat?
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Submit your enrollment for software training or Class 1–10 coaching and track
              approval status from your Student Portal.
            </p>
          </div>
          <button
            type="button"
            onClick={onEnrollClick}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0"
          >
            Start Enrollment
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
