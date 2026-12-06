import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import { AnalyticsEvents, track } from "../utils/analytics";
import { useAuthSession } from "../utils/auth";

interface HomeProps {
  darkMode?: boolean;
}

const PREVIEW_LINES = [
  {
    code: "function factorial(n) {",
    note: "Define factorial — nothing runs yet.",
    scope: "—",
  },
  {
    code: "  if (n <= 1) return 1;",
    note: "Base case: at n = 1 the answer is 1.",
    scope: "n = 1",
  },
  {
    code: "  return n * factorial(n - 1);",
    note: "Recurse: multiply n by factorial(n − 1).",
    scope: "n = 5 → 4 → …",
  },
  { code: "}", note: "End of the function body.", scope: "—" },
  {
    code: "console.log(factorial(5));",
    note: "Call it with 5 — the visualizer steps through every call.",
    scope: "prints 120",
  },
] as const;

const PRIMARY =
  "inline-flex items-center gap-2 rounded-control bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110";
const SECONDARY =
  "inline-flex items-center gap-2 rounded-control border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";

const Home = ({ darkMode }: HomeProps) => {
  void darkMode;
  const { user } = useAuthSession();
  const [activeLine, setActiveLine] = useState(4);

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-10 sm:px-6 md:py-16 lg:px-10">
      <div className="grid gap-4 lg:grid-cols-12 lg:gap-6">
        {/* Hero */}
        <section className="ui-card reveal p-8 md:p-12 lg:col-span-8">
          <h1 className="reveal reveal-1 font-display text-4xl leading-[1.05] font-bold tracking-tight text-slate-900 md:text-7xl dark:text-white">
            JS Flow Visualizer
          </h1>
          <p className="reveal reveal-2 mt-6 max-w-2xl text-lg text-slate-700 md:text-xl dark:text-slate-200">
            Visualize JavaScript execution step by step. Understand variable
            state changes, inspect logs, and learn code flow faster.
          </p>
          <div className="reveal reveal-3 mt-8 flex flex-wrap gap-3">
            {!user ? (
              <>
                <Link
                  to="/login"
                  className={PRIMARY}
                  onClick={() => track(AnalyticsEvents.LandingCtaClick)}
                >
                  Login
                  <ArrowRight size={16} aria-hidden />
                </Link>
                <Link
                  to="/register"
                  className={SECONDARY}
                  onClick={() => track(AnalyticsEvents.LandingCtaClick)}
                >
                  Register
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/playground"
                  className={PRIMARY}
                  onClick={() => track(AnalyticsEvents.LandingCtaClick)}
                >
                  Go to Workspace
                  <ArrowRight size={16} aria-hidden />
                </Link>
                {user.role === "admin" ? (
                  <Link to="/admin" className={SECONDARY}>
                    Admin Panel
                  </Link>
                ) : null}
              </>
            )}
          </div>
          <p className="reveal reveal-4 mt-8 text-sm text-slate-600 dark:text-slate-300">
            22 examples · 10 challenges · 5 free runs — no account needed to
            start.
          </p>
        </section>

        {/* Live preview fragment (the product itself, clickable) */}
        <aside
          data-ui
          aria-label="Interactive preview of the visualizer"
          className="ui-card reveal reveal-2 flex flex-col p-6 md:p-8 lg:col-span-4"
        >
          <h2 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            Live preview — click a line to step through it
          </h2>
          <div className="reveal reveal-2 flex items-center justify-between">
            <code className="text-xs text-slate-500 dark:text-slate-400">
              factorial.js
            </code>
            <span className="rounded-control bg-accent-soft px-2 py-0.5 text-xs text-cyan-900 tabular-nums dark:bg-cyan-950 dark:text-cyan-100">
              Step {activeLine + 1} / {PREVIEW_LINES.length}
            </span>
          </div>
          <div className="reveal reveal-3 mt-3 space-y-0.5">
            {PREVIEW_LINES.map((line, index) => (
              <button
                key={line.code}
                type="button"
                aria-pressed={activeLine === index}
                onClick={() => setActiveLine(index)}
                className={`rounded-control block w-full px-2 py-1 text-left transition ${
                  activeLine === index
                    ? "bg-accent-soft text-cyan-950 dark:bg-cyan-950 dark:text-cyan-100"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <code className="font-mono text-sm whitespace-pre lg:text-base">
                  {line.code}
                </code>
              </button>
            ))}
          </div>
          <p className="mt-3 min-h-10 text-sm text-slate-600 dark:text-slate-300">
            {PREVIEW_LINES[activeLine]?.note}
          </p>
          <code className="reveal reveal-4 block font-mono text-xs text-slate-500 dark:text-slate-400">
            {PREVIEW_LINES[activeLine]?.scope}
          </code>
          <Link
            to="/playground"
            className="text-accent mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-semibold hover:underline dark:text-cyan-300"
          >
            Try it in the playground
            <ArrowRight size={14} aria-hidden />
          </Link>
        </aside>

        {/* Features */}
        <section className="ui-card reveal reveal-3 p-6 md:p-8 lg:col-span-7">
          <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            See every step, not just the output
          </h2>
          <p className="mt-2 max-w-xl text-sm text-slate-700 dark:text-slate-200">
            Follow execution line by line with clear step snapshots — scope,
            call stack, and console output stay in sync at every step.
          </p>
          <img
            src="/screenshots/playground.png"
            alt="The JS Flow playground: code editor beside the execution visualizer and log"
            className="reveal reveal-4 rounded-control mt-5 h-56 w-full object-cover object-top xl:h-72"
            loading="lazy"
          />
          <div
            data-ui
            aria-hidden
            className="mt-5 flex flex-wrap items-center gap-2 text-sm"
          >
            {["n = 5", "n = 4", "n = 3", "n = 2", "n = 1"].map((label, i) => (
              <span key={label} className="inline-flex items-center gap-2">
                <span className="rounded-control bg-accent-soft px-2.5 py-1 text-cyan-950 dark:bg-cyan-950 dark:text-cyan-100">
                  {label}
                </span>
                {i < 4 ? (
                  <ArrowRight
                    size={14}
                    className="text-slate-400 dark:text-slate-500"
                  />
                ) : null}
              </span>
            ))}
          </div>
        </section>

        <section className="ui-card reveal reveal-3 flex flex-col p-6 md:p-8 lg:col-span-5">
          <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Learn by stepping
          </h2>
          <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
            Understand scope, assignments, and logs without guessing — set
            breakpoints and scrub the timeline freely.
          </p>
          <div
            data-ui
            aria-hidden
            className="mt-5 flex flex-wrap gap-2 text-sm"
          >
            {[
              "Breakpoints",
              "Timeline scrubbing",
              "Call stack",
              "Scope snapshots",
            ].map((label) => (
              <span
                key={label}
                className="rounded-control bg-slate-100 px-2.5 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {label}
              </span>
            ))}
          </div>
          <p className="mt-auto pt-5 text-sm text-slate-600 dark:text-slate-300">
            Every control drives the same trace — step forward, jump back, or
            set a breakpoint and run straight to it.
          </p>
        </section>

        <section className="ui-card reveal reveal-3 p-6 md:p-8 lg:col-span-4">
          <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Debug smarter
          </h2>
          <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
            Inspect variable states over time to catch logic bugs quickly.
          </p>
          <div className="mt-4 flex gap-4 text-sm">
            <Link
              to="/how-it-works"
              className="text-accent font-semibold hover:underline dark:text-cyan-300"
            >
              How it works
            </Link>
            <Link
              to="/contact"
              className="text-accent font-semibold hover:underline dark:text-cyan-300"
            >
              Contact us
            </Link>
          </div>
        </section>

        {/* Challenges fragment */}
        <section className="ui-card reveal reveal-3 p-6 md:p-8 lg:col-span-4">
          <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Practice with challenges
          </h2>
          <img
            src="/screenshots/challenges.png"
            alt="The challenges library with ten graded programming challenges"
            className="reveal reveal-3 rounded-control mt-3 h-36 w-full object-cover object-top"
            loading="lazy"
          />
          <ul data-ui className="mt-3 space-y-2 text-sm">
            {[
              { title: "Sum Two Numbers", meta: "10 XP", status: "Solved" },
              { title: "Fizz Buzz", meta: "20 XP", status: null },
              { title: "Factorial", meta: "25 XP", status: null },
            ].map((item) => (
              <li
                key={item.title}
                className="rounded-control flex items-center justify-between gap-2 bg-slate-100 px-3 py-2 dark:bg-slate-800"
              >
                <span className="font-medium text-slate-800 dark:text-slate-100">
                  {item.title}
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  {item.meta}
                  {item.status ? ` · ${item.status}` : ""}
                </span>
              </li>
            ))}
          </ul>
          <Link
            to="/challenges"
            className="text-accent mt-4 inline-flex items-center gap-1.5 text-sm font-semibold hover:underline dark:text-cyan-300"
          >
            Browse challenges
            <ArrowRight size={14} aria-hidden />
          </Link>
        </section>

        {/* Tutor fragment */}
        <section className="ui-card reveal reveal-4 p-6 md:p-8 lg:col-span-4">
          <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Ask why, step by step
          </h2>
          <div data-ui className="reveal reveal-3 mt-3 space-y-2 text-sm">
            <p className="rounded-control bg-slate-100 px-3 py-2 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              What does line 4 do in factorial?
            </p>
            <p className="rounded-control bg-accent-soft px-3 py-2 text-cyan-950 dark:bg-cyan-950 dark:text-cyan-100">
              Line 4 is just the closing brace — it marks the end of the
              function body; the recursion happens on line 3.
            </p>
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Answers are grounded in your actual scope and call stack.
          </p>
        </section>

        {/* Closing band */}
        <section className="reveal reveal-4 rounded-card bg-accent-soft p-8 md:p-10 lg:col-span-12 dark:bg-cyan-950">
          <div className="flex flex-wrap items-center gap-6">
            <div className="min-w-64 flex-1">
              <h2 className="font-display text-2xl font-bold tracking-tight text-cyan-950 dark:text-cyan-50">
                Run your first program in seconds
              </h2>
              <p className="mt-1 text-sm text-cyan-900 dark:text-cyan-200">
                Five free runs, no account needed. Create a free account when
                you want to save, share, and solve challenges.
              </p>
              <Link
                to={user ? "/playground" : "/register"}
                className={`${PRIMARY} mt-4`}
                onClick={() => track(AnalyticsEvents.LandingCtaClick)}
              >
                {user ? "Open the playground" : "Create a free account"}
                <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
            <img
              src="/screenshots/leaderboard.png"
              alt="The leaderboard ranking learners by XP earned"
              className="rounded-control hidden h-44 w-96 shrink-0 object-cover object-top md:block"
              loading="lazy"
            />
          </div>
        </section>

        {/* Footer close */}
        <footer className="flex flex-wrap items-center justify-between gap-4 px-2 pt-4 text-sm text-slate-500 lg:col-span-12 dark:text-slate-400">
          <p className="font-display font-semibold text-slate-700 dark:text-slate-200">
            JS Flow Visualizer
          </p>
          <nav className="flex flex-wrap gap-5" aria-label="Footer">
            <Link to="/how-it-works" className="hover:underline">
              How it works
            </Link>
            <Link to="/challenges" className="hover:underline">
              Challenges
            </Link>
            <Link to="/leaderboard" className="hover:underline">
              Leaderboard
            </Link>
            <Link to="/contact" className="hover:underline">
              Contact
            </Link>
          </nav>
          <p>Step through JavaScript, one line at a time.</p>
        </footer>
      </div>
    </div>
  );
};

export default Home;
