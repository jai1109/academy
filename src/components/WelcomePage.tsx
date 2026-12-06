import { ArrowRight, BookOpen, Code2, Lock } from 'lucide-react';
import { ACADEMY_IMAGES } from '../data/catalog';
import { useAuth } from '../context/AuthContext';
import type { TrackType } from '../types/academy';
import { ResilientImage } from './ResilientImage';

interface WelcomePageProps {
  onSelectTrack: (track: TrackType) => void;
  onExploreHome: () => void;
  onOpenStudentLogin: () => void;
  onOpenAdminLogin: () => void;
  onOpenStudentPortal: () => void;
  onOpenAdminPortal: () => void;
}

export function WelcomePage({
  onSelectTrack,
  onExploreHome,
  onOpenStudentLogin,
  onOpenAdminLogin,
  onOpenStudentPortal,
  onOpenAdminPortal,
}: WelcomePageProps) {
  const { user, profile, isAdmin } = useAuth();
  const displayName =
    profile?.displayName || user?.displayName || user?.email?.split('@')[0] || '';
  const firstName = displayName.trim().split(/\s+/)[0]?.slice(0, 14) || 'Portal';

  return (
    <div className="min-h-screen w-full flex flex-col justify-between">
      {/* Top Bar */}
      <header className="w-full border-b border-slate-200/70 bg-white/75 backdrop-blur-md">
        <div className="w-full flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-10 xl:px-12">
          <div className="inline-flex items-center gap-3 whitespace-nowrap shrink-0">
            <img
              src={ACADEMY_IMAGES.logo}
              alt="Skill Blog Academy crest"
              referrerPolicy="no-referrer"
              className="h-11 w-11 rounded-xl bg-white/95 p-1 object-contain ring-1 ring-slate-900/12 shadow-xs shrink-0"
            />
            <span className="flex flex-col leading-none">
              <span className="font-[family-name:var(--font-serif)] text-[20px] sm:text-[22px] font-bold tracking-tight text-slate-900">
                <span className="italic text-[24px] sm:text-[26px] bg-gradient-to-br from-sky-600 via-sky-700 to-emerald-600 bg-clip-text text-transparent pr-[1px]">
                  S
                </span>
                kill{' '}
                <span className="italic text-[24px] sm:text-[26px] bg-gradient-to-br from-sky-600 via-sky-700 to-emerald-600 bg-clip-text text-transparent pr-[1px]">
                  B
                </span>
                log
              </span>
              <span className="mt-1 inline-flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.32em] text-slate-600">
                <span
                  aria-hidden="true"
                  className="h-[1px] w-3 bg-gradient-to-r from-sky-600 to-emerald-500"
                />
                Academy
                <span
                  aria-hidden="true"
                  className="h-[1px] w-3 bg-gradient-to-l from-sky-600 to-emerald-500"
                />
              </span>
            </span>
          </div>

          <div className="flex items-center gap-4 sm:gap-6">
            <button
              type="button"
              onClick={onExploreHome}
              className="hidden sm:inline-block text-sm font-medium text-slate-700 hover:text-sky-700 hover:underline underline-offset-8 decoration-sky-500 transition-colors whitespace-nowrap"
            >
              View Home Page
            </button>

            {user && isAdmin ? (
              <button
                type="button"
                onClick={onOpenAdminPortal}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-semibold text-white transition-colors whitespace-nowrap"
              >
                Admin Portal
              </button>
            ) : user ? (
              <button
                type="button"
                onClick={onOpenStudentPortal}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-sm font-semibold text-white transition-colors whitespace-nowrap"
              >
                Hi, {firstName}
              </button>
            ) : (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenAdminLogin}
                  className="hidden md:inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:text-indigo-900 transition-colors whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Admin
                </button>
                <button
                  type="button"
                  onClick={onOpenStudentLogin}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-sm font-semibold text-white transition-colors whitespace-nowrap"
                >
                  Student Login
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Welcome Selector */}
      <main className="flex-1 w-full flex flex-col justify-center px-4 sm:px-6 lg:px-10 xl:px-12 py-10 lg:py-14">
        <div className="w-full space-y-8 lg:space-y-10">
          {/* Editorial Heading */}
          <div className="max-w-3xl mx-auto text-center space-y-3">
            <p className="text-xs sm:text-sm font-semibold uppercase tracking-[0.2em] text-sky-800">
              Welcome to Skill Blog Academy
            </p>
            <h1 className="font-[family-name:var(--font-serif)] text-[clamp(2rem,4vw,3.4rem)] font-bold leading-[1.12] tracking-tight text-slate-950">
              Choose your learning path
            </h1>
            <p className="text-sm sm:text-base text-slate-800 leading-relaxed max-w-2xl mx-auto">
              Select Software Training for hands-on programming, QA automation, and interview prep,
              or School Coaching for focused Class 1 to 10 board tuitions.
            </p>
          </div>

          {/* Two Primary Option Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 xl:gap-8 w-full">
            {/* Option 1: Software Training */}
            <button
              type="button"
              onClick={() => onSelectTrack('software_training')}
              className="group text-left flex flex-col overflow-hidden rounded-2xl border border-white/80 bg-white/80 backdrop-blur-md shadow-md hover:shadow-xl hover:border-sky-400 transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2"
            >
              <div className="relative h-56 sm:h-64 xl:h-72 w-full overflow-hidden bg-slate-900">
                <ResilientImage
                  src={ACADEMY_IMAGES.softwareTrack}
                  alt="Software engineering student writing code on laptop at Skill Blog Academy"
                  fallbackLabel="Software Training"
                  className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.04]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
                <div className="absolute bottom-4 left-6 right-6 flex items-end justify-between gap-4 text-white">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600/95 text-white shadow-sm shrink-0">
                      <Code2 className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-widest text-sky-200">
                        01. Career &amp; Coding
                      </p>
                      <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                        Software Training
                      </h2>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-6 p-6 sm:p-7">
                <div className="space-y-3">
                  <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                    Industry-oriented live batches with real-world projects, code reviews, resume
                    preparation, and 1-on-1 mock interviews led by practicing engineers.
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-slate-600">
                    Python · Java · C++ · React · SQL · DSA · Manual &amp; Automation Testing ·
                    Playwright TypeScript
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/80 pt-4">
                  <span className="text-xs text-slate-500">
                    Live Online · In-Center · Flexible Fees
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white group-hover:bg-sky-700 transition-colors whitespace-nowrap">
                    Enter Software Training
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </span>
                </div>
              </div>
            </button>

            {/* Option 2: School Coaching */}
            <button
              type="button"
              onClick={() => onSelectTrack('school_tuition')}
              className="group text-left flex flex-col overflow-hidden rounded-2xl border border-white/80 bg-white/80 backdrop-blur-md shadow-md hover:shadow-xl hover:border-emerald-400 transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            >
              <div className="relative h-56 sm:h-64 xl:h-72 w-full overflow-hidden bg-slate-900">
                <ResilientImage
                  src={ACADEMY_IMAGES.schoolTuition}
                  alt="School students attending guided classroom tuition at Skill Blog Academy"
                  fallbackLabel="School Coaching"
                  className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.04]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
                <div className="absolute bottom-4 left-6 right-6 flex items-end justify-between gap-4 text-white">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600/95 text-white shadow-sm shrink-0">
                      <BookOpen className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-widest text-emerald-200">
                        02. Classes 1 to 10
                      </p>
                      <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                        School Coaching
                      </h2>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-6 p-6 sm:p-7">
                <div className="space-y-3">
                  <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                    Structured small-batch tuitions with personal attention, weekly assessments,
                    board exam revision, plus dedicated career guidance and soft skills sessions.
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-slate-600">
                    CBSE · ICSE · State Board · Mathematics · Science · English · Olympiad Prep ·
                    Career Guidance
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/80 pt-4">
                  <span className="text-xs text-slate-500">
                    Small Batches · Weekly Tests · Online &amp; In-Center
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white group-hover:bg-emerald-700 transition-colors whitespace-nowrap">
                    Enter School Coaching
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </span>
                </div>
              </div>
            </button>
          </div>
        </div>
      </main>

      {/* Quiet Footer Bar */}
      <footer className="w-full border-t border-slate-200/70 bg-white/70 backdrop-blur-md">
        <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-6 lg:px-10 xl:px-12 py-4 text-xs text-slate-600">
          <p>Mon – Sat · 7:00 AM to 8:30 PM IST · softwaretrainings11@gmail.com</p>
          <div className="flex items-center gap-5 font-medium">
            <button
              type="button"
              onClick={onExploreHome}
              className="text-slate-700 hover:text-sky-700 underline underline-offset-4 decoration-slate-300"
            >
              Browse full homepage
            </button>
            {!user && (
              <button
                type="button"
                onClick={onOpenAdminLogin}
                className="md:hidden text-indigo-700 hover:text-indigo-900"
              >
                Admin Login
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
