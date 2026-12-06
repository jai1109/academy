import { ACADEMY_IMAGES } from '../data/catalog';

interface FooterProps {
  onNavigateHome: (hash?: string) => void;
  onOpenEnroll: () => void;
  onOpenLogin: () => void;
  onOpenAdminLogin: () => void;
}

export function Footer({
  onNavigateHome,
  onOpenEnroll,
  onOpenLogin,
  onOpenAdminLogin,
}: FooterProps) {
  return (
    <footer className="border-t border-slate-200/70 bg-white/70 backdrop-blur-md">
      <div className="w-full px-4 sm:px-6 py-10 lg:px-10 xl:px-12">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 font-[family-name:var(--font-display)] text-base font-bold tracking-tight text-slate-900">
              <img
                src={ACADEMY_IMAGES.logo}
                alt=""
                referrerPolicy="no-referrer"
                className="h-7 w-7 object-contain mix-blend-multiply shrink-0"
              />
              <span>
                Skill <span className="text-sky-600">Blog</span> Academy
              </span>
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Mon – Sat · 7:00 AM to 8:30 PM IST · softwaretrainings11@gmail.com
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-600">
            <a
              href="#programming"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome('#programming');
              }}
              className="hover:text-sky-700 transition-colors"
            >
              Programming
            </a>
            <a
              href="#tuitions"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome('#tuitions');
              }}
              className="hover:text-emerald-700 transition-colors"
            >
              Tuitions 1–10
            </a>
            <button
              type="button"
              onClick={onOpenEnroll}
              className="text-sky-700 hover:text-sky-800 transition-colors"
            >
              Enroll Now
            </button>
            <button
              type="button"
              onClick={onOpenLogin}
              className="hover:text-slate-900 transition-colors"
            >
              Student Login
            </button>
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="text-indigo-600 hover:text-indigo-800 transition-colors"
            >
              Admin Login
            </button>
          </div>
        </div>

        <p className="mt-6 border-t border-slate-100 pt-5 text-xs text-slate-400">
          © {new Date().getFullYear()} Skill Blog Academy. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
