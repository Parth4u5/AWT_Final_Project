import { Languages, Moon, Shield, Sun, Workflow } from "lucide-react";
import { Link, useNavigate } from "react-router";

import { useLanguage } from "../i18n/index";
import { logoutUser, useAuthSession } from "../utils/auth";

interface NavbarProps {
  darkMode: boolean;
  onToggleTheme: () => void;
}

const NAV_LINK =
  "rounded-control px-2 py-1 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white";

const Navbar = ({ darkMode, onToggleTheme }: NavbarProps) => {
  const navigate = useNavigate();
  const { user } = useAuthSession();
  const { lang, setLang, t } = useLanguage();

  const handleLogout = async () => {
    await logoutUser();
    navigate("/login");
  };

  return (
    <nav className="sticky top-0 z-40 bg-white dark:bg-slate-900">
      <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
        {/* Brand (the logo is the Home link) */}
        <Link to="/" className="flex shrink-0 items-center gap-2">
          <span className="rounded-control bg-accent-soft text-accent p-1.5 dark:bg-cyan-950">
            <Workflow size={18} aria-hidden />
          </span>
          <span className="font-display hidden text-base font-bold tracking-tight text-slate-900 min-[420px]:inline dark:text-white">
            JS Flow
          </span>
        </Link>

        {/* Links */}
        <div className="flex items-center gap-1 text-sm md:gap-2">
          <Link to="/lessons" className={`${NAV_LINK} hidden xl:inline-flex`}>
            {t("nav.lessons")}
          </Link>
          <Link
            to="/how-it-works"
            className={`${NAV_LINK} hidden lg:inline-flex`}
          >
            {t("nav.howItWorks")}
          </Link>
          <Link to="/contact" className={`${NAV_LINK} hidden md:inline-flex`}>
            {t("nav.contact")}
          </Link>
          <Link to="/challenges" className={NAV_LINK}>
            {t("nav.challenges")}
          </Link>
          <Link
            to="/leaderboard"
            className={`${NAV_LINK} hidden sm:inline-flex`}
          >
            {t("nav.leaderboard")}
          </Link>

          {!user && (
            <>
              <Link to="/login" className={NAV_LINK}>
                {t("nav.login")}
              </Link>
              <Link
                to="/register"
                className="rounded-control bg-accent px-3.5 py-1.5 text-sm font-semibold text-white transition hover:brightness-110"
              >
                {t("nav.register")}
              </Link>
            </>
          )}

          {user && (
            <>
              <Link to="/dashboard" className={NAV_LINK}>
                {t("nav.dashboard")}
              </Link>
              {user.role === "admin" && (
                <Link
                  to="/admin"
                  className="rounded-control bg-accent-soft hidden items-center gap-1.5 px-3 py-1.5 text-sm font-semibold text-cyan-900 transition hover:brightness-95 sm:inline-flex dark:bg-cyan-950 dark:text-cyan-200"
                >
                  <Shield size={14} aria-hidden />
                  {t("nav.admin")}
                </Link>
              )}
              <button
                onClick={handleLogout}
                className="rounded-control px-2 py-1 text-sm font-medium text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                {t("nav.logout")}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setLang(lang === "hi" ? "en" : "hi")}
            aria-label={t("nav.language")}
            className="rounded-control ml-1 inline-flex items-center gap-1.5 border border-slate-300 px-2 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 sm:px-2.5 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Languages size={14} aria-hidden />
            <span className="hidden lg:inline">
              {lang === "hi" ? "EN" : "हिंदी"}
            </span>
          </button>

          <button
            onClick={onToggleTheme}
            aria-label={
              darkMode ? "Switch to light theme" : "Switch to dark theme"
            }
            className="rounded-control ml-1 inline-flex items-center gap-1.5 border border-slate-300 px-2 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 sm:px-2.5 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {darkMode ? (
              <Sun size={14} aria-hidden />
            ) : (
              <Moon size={14} aria-hidden />
            )}
            <span className="hidden lg:inline">
              {darkMode ? t("nav.themeLight") : t("nav.themeDark")}
            </span>
          </button>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
