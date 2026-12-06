import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ACADEMY_IMAGES } from '../data/catalog';

export type ActivePage = 'home' | 'student_portal' | 'admin_portal';

interface NavbarProps {
  activePage: ActivePage;
  guestName?: string | null;
  onNavigateHome: (hash?: string) => void;
  onOpenStudentPortal: () => void;
  onOpenAdminPortal: () => void;
  onOpenLogin: () => void;
  onOpenEnroll: () => void;
}

export function Navbar({
  activePage,
  guestName,
  onNavigateHome,
  onOpenStudentPortal,
  onOpenAdminPortal,
  onOpenLogin,
  onOpenEnroll,
}: NavbarProps) {
  const { user, profile, isAdmin } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeDisplayName =
    profile?.displayName || user?.displayName || user?.email?.split('@')[0] || guestName || '';

  const firstName = activeDisplayName.trim().split(/\s+/)[0]?.slice(0, 14) || 'Portal';

  const handleLink = (hash: string) => {
    setMobileOpen(false);
    onNavigateHome(hash);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/75 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6 lg:px-8">
        {/* Zone 1: Brand logo & wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setMobileOpen(false);
            onNavigateHome('#top');
          }}
          className="inline-flex items-center gap-2.5 font-[family-name:var(--font-display)] text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-sm"
        >
          <img
            src={ACADEMY_IMAGES.logo}
            alt=""
            referrerPolicy="no-referrer"
            className="h-9 w-9 object-contain mix-blend-multiply shrink-0"
          />
          <span>
            Byte<span className="text-sky-600">Bridge</span> Academy
          </span>
        </a>

        {/* Zone 2: Clean single-line nav links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <a
            href="#programming"
            onClick={(e) => {
              e.preventDefault();
              handleLink('#programming');
            }}
            className="whitespace-nowrap shrink-0 transition-colors hover:text-sky-700 hover:underline underline-offset-8 decoration-sky-500"
          >
            Programming
          </a>
          <a
            href="#tuitions"
            onClick={(e) => {
              e.preventDefault();
              handleLink('#tuitions');
            }}
            className="whitespace-nowrap shrink-0 transition-colors hover:text-emerald-700 hover:underline underline-offset-8 decoration-emerald-500"
          >
            Tuitions 1–10
          </a>
          <a
            href="#mentors"
            onClick={(e) => {
              e.preventDefault();
              handleLink('#mentors');
            }}
            className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline underline-offset-8 decoration-slate-400"
          >
            Mentors
          </a>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenEnroll();
            }}
            className="whitespace-nowrap shrink-0 transition-colors hover:text-sky-700 hover:underline underline-offset-8 decoration-sky-500"
          >
            Enroll
          </button>
          {user && isAdmin ? (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenAdminPortal();
              }}
              className={`whitespace-nowrap shrink-0 transition-colors underline-offset-8 ${
                activePage === 'admin_portal'
                  ? 'text-indigo-700 underline decoration-indigo-600'
                  : 'text-indigo-600 hover:text-indigo-800 hover:underline decoration-indigo-500'
              }`}
            >
              Admin Console
            </button>
          ) : user ? (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenStudentPortal();
              }}
              className={`whitespace-nowrap shrink-0 transition-colors underline-offset-8 ${
                activePage === 'student_portal'
                  ? 'text-sky-700 underline decoration-sky-600'
                  : 'text-slate-600 hover:text-slate-900 hover:underline decoration-sky-500'
              }`}
            >
              My Portal
            </button>
          ) : null}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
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
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-slate-200 bg-white px-6 py-4 flex flex-col gap-3 text-sm font-medium text-slate-700"
        >
          <a
            href="#programming"
            onClick={(e) => {
              e.preventDefault();
              handleLink('#programming');
            }}
            className="py-2 hover:text-sky-700"
          >
            Programming
          </a>
          <a
            href="#tuitions"
            onClick={(e) => {
              e.preventDefault();
              handleLink('#tuitions');
            }}
            className="py-2 hover:text-emerald-700"
          >
            Tuitions 1–10
          </a>
          <a
            href="#mentors"
            onClick={(e) => {
              e.preventDefault();
              handleLink('#mentors');
            }}
            className="py-2 hover:text-slate-900"
          >
            Mentors
          </a>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenEnroll();
            }}
            className="py-2 text-left hover:text-sky-700"
          >
            Enroll Now
          </button>
          {user && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenStudentPortal();
              }}
              className="py-2 text-left text-sky-700"
            >
              Student Portal
            </button>
          )}
          {user && isAdmin && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenAdminPortal();
              }}
              className="py-2 text-left text-indigo-700"
            >
              Admin Console
            </button>
          )}
        </nav>
      )}
    </header>
  );
}
