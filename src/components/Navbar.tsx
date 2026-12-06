import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Code2,
  Compass,
  GraduationCap,
  Home,
  LayoutDashboard,
  Menu,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ACADEMY_IMAGES } from '../data/catalog';

export type ActivePage = 'welcome' | 'home' | 'student_portal' | 'admin_portal';

interface NavbarProps {
  activePage: ActivePage;
  guestName?: string | null;
  onOpenWelcome: () => void;
  onNavigateHome: (hash?: string) => void;
  onOpenStudentPortal: () => void;
  onOpenAdminPortal: () => void;
  onOpenLogin: () => void;
  onOpenEnroll: () => void;
}

type ActiveSection = 'top' | 'programming' | 'tuitions' | 'mentors';

export function Navbar({
  activePage,
  guestName,
  onOpenWelcome,
  onNavigateHome,
  onOpenStudentPortal,
  onOpenAdminPortal,
  onOpenLogin,
  onOpenEnroll,
}: NavbarProps) {
  const { user, profile, isAdmin } = useAuth();
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<ActiveSection>('top');
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const activeDisplayName =
    profile?.displayName || user?.displayName || user?.email?.split('@')[0] || guestName || '';

  const firstName = activeDisplayName.trim().split(/\s+/)[0]?.slice(0, 14) || 'Portal';

  // Close desktop scroll-dashboard dropdown on outside click or Escape
  useEffect(() => {
    if (!dashboardOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDashboardOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDashboardOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [dashboardOpen]);

  // Lightweight scroll-spy to highlight the active homepage section inside the Dashboard menu
  useEffect(() => {
    if (activePage !== 'home') return;
    const handleScroll = () => {
      const ids: ActiveSection[] = ['mentors', 'tuitions', 'programming', 'top'];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 160) {
            setActiveSection(id);
            return;
          }
        }
      }
      setActiveSection('top');
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [activePage]);

  const closeMenus = () => {
    setDashboardOpen(false);
    setMobileOpen(false);
  };

  const handleLink = (hash: string) => {
    closeMenus();
    onNavigateHome(hash);
  };

  const dashboardItems = [
    {
      key: 'welcome',
      label: 'Welcome Page',
      subtitle: 'Choose Software or School Coaching',
      icon: Compass,
      accent: 'text-slate-600',
      active: activePage === 'welcome',
      onClick: () => {
        closeMenus();
        onOpenWelcome();
      },
    },
    {
      key: 'top',
      label: 'Home Overview',
      subtitle: 'Academy highlights & key stats',
      icon: Home,
      accent: 'text-sky-600',
      active: activePage === 'home' && activeSection === 'top',
      onClick: () => handleLink('#top'),
    },
    {
      key: 'programming',
      label: 'Programming',
      subtitle: 'Python, Java, React, QA & Playwright',
      icon: Code2,
      accent: 'text-sky-600',
      active: activePage === 'home' && activeSection === 'programming',
      onClick: () => handleLink('#programming'),
    },
    {
      key: 'tuitions',
      label: 'Coaching',
      subtitle: 'Classes 1–10 · CBSE, ICSE & State',
      icon: BookOpen,
      accent: 'text-emerald-600',
      active: activePage === 'home' && activeSection === 'tuitions',
      onClick: () => handleLink('#tuitions'),
    },
    {
      key: 'mentors',
      label: 'Mentors',
      subtitle: 'Faculty, outcomes & reviews',
      icon: Users,
      accent: 'text-slate-700',
      active: activePage === 'home' && activeSection === 'mentors',
      onClick: () => handleLink('#mentors'),
    },
    {
      key: 'enroll',
      label: 'Enroll Now',
      subtitle: 'Apply for a course or tuition batch',
      icon: UserPlus,
      accent: 'text-sky-700',
      active: false,
      onClick: () => {
        closeMenus();
        onOpenEnroll();
      },
    },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/80 backdrop-blur-md">
      <div className="w-full flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-10 xl:px-12">
        {/* Zone 1: Classic brand logo & wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            closeMenus();
            onNavigateHome('#top');
          }}
          className="group inline-flex items-center gap-3 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-lg py-0.5"
        >
          <img
            src={ACADEMY_IMAGES.logo}
            alt="Skill Blog Academy crest"
            referrerPolicy="no-referrer"
            className="h-11 w-11 rounded-xl bg-white/95 p-1 object-contain ring-1 ring-slate-900/12 shadow-xs transition-transform duration-200 group-hover:scale-[1.03] shrink-0"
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
        </a>

        {/* Zone 2: Center Slogan */}
        <p className="hidden lg:inline-flex items-center gap-3 min-w-0 truncate select-none">
          <span
            aria-hidden="true"
            className="h-[1px] w-6 bg-gradient-to-r from-transparent to-sky-500/70 shrink-0"
          />
          <span className="font-[family-name:var(--font-serif)] italic text-[17px] xl:text-[19px] font-medium tracking-wide text-slate-800 truncate">
            Turn <span className="text-sky-700 font-semibold">curiosity</span> into{' '}
            <span className="text-emerald-700 font-semibold">Capability</span>
          </span>
          <span
            aria-hidden="true"
            className="h-[1px] w-6 bg-gradient-to-l from-transparent to-emerald-500/70 shrink-0"
          />
        </p>

        {/* Zone 3: Scrollable Dashboard dropdown + Primary action */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div ref={dropdownRef} className="relative hidden md:block">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={dashboardOpen}
              onClick={() => setDashboardOpen((prev) => !prev)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                dashboardOpen
                  ? 'border-sky-400 bg-sky-50/80 text-sky-800'
                  : 'border-slate-200/90 bg-white/90 text-slate-700 hover:border-sky-300 hover:text-sky-700'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 text-sky-600 shrink-0" />
              <span>Dashboard</span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                  dashboardOpen ? 'rotate-180 text-sky-600' : ''
                }`}
              />
            </button>

            {dashboardOpen && (
              <nav
                role="menu"
                aria-label="Scrollable Dashboard Navigation"
                className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-md shadow-xl overflow-hidden z-50"
              >
                <div className="border-b border-slate-100 px-3.5 py-2.5 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                    Navigate Academy
                  </span>
                  <span className="text-[11px] text-slate-400">Scroll</span>
                </div>

                <div className="max-h-72 overflow-y-auto overscroll-contain p-1.5 space-y-0.5">
                  {dashboardItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.key}
                        role="menuitem"
                        type="button"
                        onClick={item.onClick}
                        className={`w-full flex items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                          item.active
                            ? 'bg-sky-50 text-sky-900'
                            : 'text-slate-700 hover:bg-slate-50 hover:text-slate-950'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            item.active ? 'text-sky-600' : item.accent
                          }`}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2 text-sm font-semibold leading-tight">
                            <span>{item.label}</span>
                            {item.active && (
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 rounded-full bg-sky-600 shrink-0"
                              />
                            )}
                          </span>
                          <span className="block text-xs text-slate-500 mt-0.5 truncate">
                            {item.subtitle}
                          </span>
                        </span>
                      </button>
                    );
                  })}

                  {user && (
                    <div className="my-1 border-t border-slate-100 pt-1 space-y-0.5">
                      <button
                        role="menuitem"
                        type="button"
                        onClick={() => {
                          closeMenus();
                          onOpenStudentPortal();
                        }}
                        className={`w-full flex items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                          activePage === 'student_portal'
                            ? 'bg-sky-50 text-sky-900'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <GraduationCap className="w-4 h-4 mt-0.5 text-sky-600 shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold leading-tight">
                            My Portal
                          </span>
                          <span className="block text-xs text-slate-500 mt-0.5">
                            Enrollments, exams &amp; mock interviews
                          </span>
                        </span>
                      </button>

                      {isAdmin && (
                        <button
                          role="menuitem"
                          type="button"
                          onClick={() => {
                            closeMenus();
                            onOpenAdminPortal();
                          }}
                          className={`w-full flex items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                            activePage === 'admin_portal'
                              ? 'bg-indigo-50 text-indigo-900'
                              : 'text-indigo-700 hover:bg-indigo-50/70'
                          }`}
                        >
                          <ShieldCheck className="w-4 h-4 mt-0.5 text-indigo-600 shrink-0" />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold leading-tight">
                              Admin Console
                            </span>
                            <span className="block text-xs text-indigo-500 mt-0.5">
                              Manage students, demos &amp; interviews
                            </span>
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </nav>
            )}
          </div>

          <button
            type="button"
            onClick={
              user
                ? isAdmin && activePage !== 'admin_portal'
                  ? onOpenAdminPortal
                  : onOpenStudentPortal
                : onOpenLogin
            }
            className={`px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
              user && isAdmin
                ? 'bg-indigo-600 hover:bg-indigo-700 focus-visible:ring-indigo-500'
                : 'bg-sky-600 hover:bg-sky-700 focus-visible:ring-sky-500'
            }`}
          >
            {user && isAdmin
              ? activePage === 'admin_portal'
                ? 'Student View'
                : 'Admin Portal'
              : user || guestName
                ? `Hi, ${firstName}`
                : 'Student Login'}
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close dashboard menu' : 'Open dashboard menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Subtle slogan strip on smaller screens where center header slot is hidden */}
      <div className="lg:hidden border-t border-slate-200/60 bg-white/60 px-4 py-1 text-center">
        <p className="font-[family-name:var(--font-serif)] italic text-xs sm:text-sm font-medium text-slate-700">
          Turn <span className="text-sky-700 font-semibold">curiosity</span> into{' '}
          <span className="text-emerald-700 font-semibold">Capability</span>
        </p>
      </div>

      {/* Mobile scrollable Dashboard menu */}
      {mobileOpen && (
        <nav
          aria-label="Mobile dashboard navigation"
          className="md:hidden border-t border-slate-200 bg-white/95 backdrop-blur-md px-4 py-3 max-h-[65vh] overflow-y-auto overscroll-contain space-y-1 text-sm font-medium text-slate-700"
        >
          <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            Dashboard
          </p>
          {dashboardItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                  item.active
                    ? 'bg-sky-50 text-sky-900 font-semibold'
                    : 'hover:bg-slate-50 text-slate-700'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${item.accent}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
          {user && (
            <button
              type="button"
              onClick={() => {
                closeMenus();
                onOpenStudentPortal();
              }}
              className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sky-700 hover:bg-sky-50"
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>Student Portal</span>
            </button>
          )}
          {user && isAdmin && (
            <button
              type="button"
              onClick={() => {
                closeMenus();
                onOpenAdminPortal();
              }}
              className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-indigo-700 hover:bg-indigo-50"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Admin Console</span>
            </button>
          )}
        </nav>
      )}
    </header>
  );
}
