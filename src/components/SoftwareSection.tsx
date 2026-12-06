import { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { SOFTWARE_COURSES } from '../data/catalog';
import type { CourseLevel, EnrollmentPrefill, SoftwareCourse } from '../types/academy';

interface SoftwareSectionProps {
  onSelectCourse: (prefill: EnrollmentPrefill) => void;
}

const LEVEL_FILTERS: Array<'All' | CourseLevel> = [
  'All',
  'Beginner',
  'Intermediate',
  'Career Track',
];

const ACCENT_STYLES: Record<
  SoftwareCourse['accent'],
  { codeText: string; bar: string; hover: string }
> = {
  cyan: {
    codeText: 'text-sky-700',
    bar: 'bg-sky-500',
    hover: 'hover:border-sky-300',
  },
  indigo: {
    codeText: 'text-indigo-700',
    bar: 'bg-indigo-500',
    hover: 'hover:border-indigo-300',
  },
  emerald: {
    codeText: 'text-emerald-700',
    bar: 'bg-emerald-500',
    hover: 'hover:border-emerald-300',
  },
  amber: {
    codeText: 'text-amber-700',
    bar: 'bg-amber-500',
    hover: 'hover:border-amber-300',
  },
};

export function SoftwareSection({ onSelectCourse }: SoftwareSectionProps) {
  const [selectedLevel, setSelectedLevel] = useState<'All' | CourseLevel>('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const visibleCourses =
    selectedLevel === 'All'
      ? SOFTWARE_COURSES
      : SOFTWARE_COURSES.filter((c) => c.level === selectedLevel);

  const handleEnroll = (course: SoftwareCourse) => {
    onSelectCourse({
      trackType: 'software_training',
      programId: course.id,
      programTitle: course.title,
      gradeLevel: course.level === 'Beginner' ? 'School / College Beginner' : 'College / Career',
      board: 'Not Applicable',
      subjects: [...course.recommendedModules],
      monthlyFee: 0,
    });
  };

  return (
    <section id="programming" className="bg-transparent border-b border-white/45 py-16 lg:py-20">
      <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between mb-10">
          <div className="max-w-xl space-y-2.5">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
              01. Software Training
            </h2>
            <p className="text-sm sm:text-base text-slate-800 leading-relaxed">
              Live hands-on programming courses for school, college, and career learners with
              weekly projects and mentor feedback.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter software courses by level"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-white/75 backdrop-blur-md p-1 border border-white/70 shadow-xs self-start lg:self-auto"
          >
            {LEVEL_FILTERS.map((level) => {
              const active = selectedLevel === level;
              return (
                <button
                  key={level}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setSelectedLevel(level)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-sky-600 text-white font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {level === 'All' ? 'All Tracks' : level}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clean scannable course grid */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {visibleCourses.map((course) => {
            const styles = ACCENT_STYLES[course.accent];
            const isExpanded = expandedId === course.id;

            return (
              <article
                key={course.id}
                className={`flex flex-col justify-between rounded-2xl border border-white/70 bg-white/75 backdrop-blur-md p-6 shadow-sm transition-colors ${styles.hover}`}
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`font-[family-name:var(--font-mono)] text-xs font-semibold ${styles.codeText}`}
                    >
                      {course.shortCode}
                    </span>
                    <span className="text-xs text-slate-500 whitespace-nowrap">
                      {course.level} · {course.durationWeeks} wks
                    </span>
                  </div>

                  <div className={`h-0.5 w-8 rounded-full ${styles.bar}`} />

                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">{course.title}</h3>
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                      {course.summary}
                    </p>
                  </div>

                  {isExpanded && (
                    <ul className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                      {course.syllabus.map((item, idx) => (
                        <li key={item} className="flex gap-2.5 leading-relaxed">
                          <span className="font-[family-name:var(--font-mono)] text-slate-400 tabular-nums shrink-0">
                            0{idx + 1}
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="mt-6 space-y-3.5 pt-4 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500">Flexible / negotiable fee</span>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : course.id)}
                      className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-sky-700 transition-colors whitespace-nowrap"
                    >
                      {isExpanded ? 'Hide syllabus' : 'Syllabus'}
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleEnroll(course)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-sky-600 transition-colors whitespace-nowrap"
                  >
                    Enroll in Course
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
