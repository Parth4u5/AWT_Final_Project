import { Languages, Menu, Moon, Shield, Sun, Workflow, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";

import type { DictKey } from "../i18n/dictionaries";
import { useLanguage } from "../i18n/index";
import { logoutUser, useAuthSession } from "../utils/auth";

interface NavbarProps {
  darkMode: boolean;
  onToggleTheme: () => void;
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500";

interface CenterLink {
  to: string;
  labelKey: DictKey;
  /** Extra visibility classes (e.g. widest-tier-only links). */
  className?: string;
}

const CENTER_LINKS: CenterLink[] = [
  { to: "/how-it-works", labelKey: "nav.howItWorks" },
  { to: "/contact", labelKey: "nav.contact" },
  { to: "/challenges", labelKey: "nav.challenges" },
  { to: "/leaderboard", labelKey: "nav.leaderboard" },
  { to: "/dashboard", labelKey: "nav.dashboard" },
  // Lessons stays reachable at the widest tier (existing route preserved);
  // below 2xl the capsule carries exactly the five core links.
  {
    to: "/lessons",
    labelKey: "nav.lessons",
    className: "hidden 2xl:inline-flex",
  },
];

const CHIP_CLASS =
  "rounded-full border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 sm:px-3 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800";

export default function Navbar({ darkMode, onToggleTheme }: NavbarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuthSession();
  const { lang, setLang, t } = useLanguage();
  const reduceMotion = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);

  const handleLogout = async () => {
    await logoutUser();
    navigate("/login");
  };

  // Close the mobile menu on route change (render-time adjustment, the
  // React-sanctioned pattern), plus Escape/outside click via effect below.
  const [prevPathname, setPrevPathname] = useState(location.pathname);
  if (location.pathname !== prevPathname) {
    setPrevPathname(location.pathname);
    setMenuOpen(false);
  }

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    const onPointerDown = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [menuOpen]);

  const pillTransition = reduceMotion
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 420, damping: 34 };

  const centerLinkClass = ({ isActive }: { isActive: boolean }) =>
    `relative rounded-full px-2.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors 2xl:px-3.5 ${FOCUS_RING} ${
      isActive
        ? "text-cyan-800 dark:text-cyan-200"
        : "text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
    }`;

  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-control px-3 py-2.5 text-sm font-medium transition-colors ${FOCUS_RING} ${
      isActive
        ? "bg-cyan-500/10 text-cyan-800 dark:bg-cyan-400/10 dark:text-cyan-200"
        : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
    }`;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-50 px-4 sm:px-6 lg:px-10">
      <nav
        ref={navRef}
        aria-label="Primary Navigation"
        className="rounded-tile shadow-tile pointer-events-auto relative mx-auto grid w-full max-w-[1600px] grid-cols-[auto_1fr_auto] items-center gap-2 border border-slate-200 bg-white/80 py-2 pr-2 pl-3 backdrop-blur-md sm:gap-3 dark:border-slate-800/80 dark:bg-slate-900/80 dark:shadow-none"
      >
        {/* Brand */}
        <Link
          to="/"
          className={`flex shrink-0 items-center gap-2 rounded-full ${FOCUS_RING}`}
          aria-label="JS Flow home"
        >
          <span className="rounded-xl bg-cyan-500/15 p-1.5 text-cyan-600 ring-1 ring-cyan-500/25 dark:text-cyan-300">
            <Workflow size={18} aria-hidden />
          </span>
          <span className="font-display hidden text-base font-bold tracking-tight whitespace-nowrap text-slate-900 min-[420px]:inline dark:text-white">
            JS Flow
          </span>
        </Link>

        {/* Center links with gliding active pill (desktop) */}
        <div className="hidden min-w-0 items-center gap-0.5 justify-self-center lg:flex">
          {CENTER_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                `${centerLinkClass({ isActive })} ${link.className ?? "inline-flex"}`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <motion.span
                      layoutId="active-nav-pill"
                      aria-hidden
                      className="absolute inset-0 rounded-full border border-cyan-500/30 bg-cyan-500/15 dark:border-cyan-400/25 dark:bg-cyan-400/10"
                      transition={pillTransition}
                    />
                  ) : null}
                  <span className="relative z-10">{t(link.labelKey)}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>

        {/* Right utility cluster */}
        <div className="flex min-w-0 items-center gap-1.5 justify-self-end sm:gap-2">
          <button
            type="button"
            onClick={() => setLang(lang === "hi" ? "en" : "hi")}
            aria-label={t("nav.language")}
            className={`${CHIP_CLASS} inline-flex items-center gap-1.5 ${FOCUS_RING}`}
          >
            <Languages size={14} aria-hidden />
            <span className="hidden lg:inline">
              {lang === "hi" ? "EN" : "हिंदी"}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              darkMode ? "Switch to light theme" : "Switch to dark theme"
            }
            className={`${CHIP_CLASS} inline-flex items-center gap-1.5 ${FOCUS_RING}`}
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

          {/* Auth actions (desktop cluster) */}
          <div className="hidden items-center gap-1.5 lg:flex">
            {user ? (
              <>
                {user.role === "admin" ? (
                  <Link
                    to="/admin"
                    className={`inline-flex items-center gap-1.5 rounded-full bg-cyan-500/10 px-3 py-1.5 text-sm font-semibold text-cyan-800 transition hover:bg-cyan-500/20 dark:text-cyan-200 ${FOCUS_RING}`}
                  >
                    <Shield size={14} aria-hidden />
                    {t("nav.admin")}
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-400/10 ${FOCUS_RING}`}
                >
                  {t("nav.logout")}
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className={`rounded-full px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 ${FOCUS_RING}`}
                >
                  {t("nav.login")}
                </Link>
                <Link
                  to="/register"
                  className={`bg-accent rounded-full px-3.5 py-1.5 text-sm font-semibold text-white transition hover:brightness-110 ${FOCUS_RING}`}
                >
                  {t("nav.register")}
                </Link>
              </>
            )}
          </div>

          {/* Mobile menu trigger */}
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            className={`${CHIP_CLASS} inline-flex items-center lg:hidden ${FOCUS_RING}`}
          >
            {menuOpen ? (
              <X size={16} aria-hidden />
            ) : (
              <Menu size={16} aria-hidden />
            )}
          </button>
        </div>

        {/* Mobile dropdown card */}
        {menuOpen ? (
          <div
            id="mobile-nav-menu"
            className="rounded-tile absolute top-full left-1/2 mt-3 w-[min(92vw,340px)] -translate-x-1/2 border border-slate-200 bg-white/95 p-2 shadow-xl shadow-slate-950/10 backdrop-blur-md lg:hidden dark:border-slate-800/80 dark:bg-slate-900/95 dark:shadow-black/40"
          >
            <div className="flex flex-col">
              {CENTER_LINKS.map((link) => (
                <NavLink key={link.to} to={link.to} className={mobileLinkClass}>
                  {t(link.labelKey)}
                </NavLink>
              ))}
              {user?.role === "admin" ? (
                <NavLink to="/admin" className={mobileLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <Shield size={14} aria-hidden />
                    {t("nav.admin")}
                  </span>
                </NavLink>
              ) : null}
            </div>
            <div className="mt-2 border-t border-slate-200 pt-2 dark:border-slate-800">
              {user ? (
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className={`rounded-control w-full px-3 py-2.5 text-left text-sm font-medium text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-400/10 ${FOCUS_RING}`}
                >
                  {t("nav.logout")}
                </button>
              ) : (
                <div className="flex gap-2 p-1">
                  <Link
                    to="/login"
                    className={`flex-1 rounded-full border border-slate-300 px-3 py-2 text-center text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 ${FOCUS_RING}`}
                  >
                    {t("nav.login")}
                  </Link>
                  <Link
                    to="/register"
                    className={`bg-accent flex-1 rounded-full px-3 py-2 text-center text-sm font-semibold text-white transition hover:brightness-110 ${FOCUS_RING}`}
                  >
                    {t("nav.register")}
                  </Link>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </nav>
    </div>
  );
}
