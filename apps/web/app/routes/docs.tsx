import { Link } from "react-router";

import {
  BentoGrid,
  type DesktopSpan,
  type TabletSpan,
  Tile,
} from "../../src/components/ui/bento";

const SECTIONS = [
  { id: "getting-started", title: "Getting started" },
  { id: "playground", title: "The playground" },
  { id: "supported-javascript", title: "Supported JavaScript" },
  { id: "challenges", title: "Challenges, XP, and streaks" },
  { id: "ai-tutor", title: "AI tutor" },
  { id: "privacy-security", title: "Privacy and security" },
  { id: "embed", title: "Embedding snippets" },
  { id: "api", title: "API overview" },
] as const;

function Section({
  id,
  title,
  span = 12,
  tabletSpan,
  children,
}: {
  id: string;
  title: string;
  span?: DesktopSpan;
  tabletSpan?: TabletSpan;
  children: React.ReactNode;
}) {
  return (
    <Tile
      as="section"
      id={id}
      span={span}
      tabletSpan={tabletSpan}
      className="scroll-mt-24 p-5 sm:p-6"
    >
      <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-sm leading-6 text-slate-700 dark:text-slate-300">
        {children}
      </div>
    </Tile>
  );
}

export default function Docs() {
  return (
    <BentoGrid as="main" className="py-10 md:py-14">
      <Tile span={12} className="p-6 sm:p-8">
        <h1 className="font-display text-4xl leading-[1.05] font-bold tracking-tight text-slate-900 dark:text-white">
          Documentation
        </h1>
        <p className="mt-4 max-w-3xl text-base text-slate-700 dark:text-slate-200">
          JS Flow Visualizer runs your JavaScript through a real interpreter
          that records every step — then lets you scrub, step, and re-run
          through that recording with scope, call stack, and console output in
          sync. This page explains what you can do with it and exactly which
          JavaScript it understands.
        </p>
      </Tile>

      <Tile
        as="nav"
        span={12}
        aria-label="Documentation sections"
        className="p-5"
      >
        <h2 className="sr-only">Sections</h2>
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {SECTIONS.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="text-accent font-semibold hover:underline dark:text-cyan-300"
              >
                {section.title}
              </a>
            </li>
          ))}
        </ul>
      </Tile>

      <Section
        id="getting-started"
        title="Getting started"
        span={6}
        tabletSpan={6}
      >
        <p>
          Open the{" "}
          <Link
            to="/playground"
            className="text-accent font-semibold hover:underline dark:text-cyan-300"
          >
            playground
          </Link>{" "}
          and press <strong>Run</strong>. No account is needed for your first
          five runs. After that, running code requires a free account — browsing
          examples, challenges, and shared sessions always stays available
          without one.
        </p>
        <p>
          The fastest way in is the example library on the playground page: pick
          an example, run it, then step through the trace one event at a time.
          Share creates a link that encodes your code (and, when you are logged
          in and save the session, the exact step) in the URL.
        </p>
      </Section>

      <Section id="playground" title="The playground" span={6} tabletSpan={6}>
        <p>Every run produces the same four synchronized views:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Flow graph</strong> — one node per executed event, linked in
            execution order. The highlighted node is the current step; the view
            follows it as you scrub.
          </li>
          <li>
            <strong>Scope inspector</strong> — variables visible at the current
            step, grouped by scope, with the call stack beside them.
          </li>
          <li>
            <strong>Execution log</strong> — console output in order, each line
            tied to the step that produced it.
          </li>
          <li>
            <strong>Timeline</strong> — scrub to any step, play/pause at your
            chosen speed, or set breakpoints and run straight to them.
          </li>
        </ul>
        <p>
          Logged-in users can save the current code (and the exact trace it
          produced) as a session, mark it public or private, fork other
          people&apos;s public sessions, and review everything from the{" "}
          <Link
            to="/dashboard"
            className="text-accent font-semibold hover:underline dark:text-cyan-300"
          >
            dashboard
          </Link>
          .
        </p>
      </Section>

      <Section id="supported-javascript" title="Supported JavaScript" span={12}>
        <p>
          The visualizer interprets a supported subset of JavaScript directly —
          there is no `eval` and no regular-expression simulation. Supported
          today:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Declarations: `var`, `let`, `const`, function declarations</li>
          <li>
            Expressions: arithmetic/logic/comparison operators, template
            literals, member access and indexing, calls, arrow functions
          </li>
          <li>
            Control flow: `if/else`, loops, `break`/`continue`,
            `try/catch/finally`
          </li>
          <li>
            Data: arrays and objects, methods such as `push`, `pop`, `indexOf`
          </li>
          <li>Functions: recursion, closures, default parameters</li>
          <li>
            Classes: constructors, methods, `extends`, `super(...)`, instance
            fields, statics, getters/setters
          </li>
          <li>
            Async: `async` functions and `await`, scheduled on a deterministic
            microtask queue between steps
          </li>
          <li>`console.log` with multiple arguments</li>
        </ul>
        <p>
          Unsupported constructs — generators, modules, computed class members,
          the `Promise` constructor surface — are flagged in the editor before
          you run, and the full deviation list lives in{" "}
          <code>packages/engine/README.md</code> in the repository. The engine
          is step-budgeted, so an accidental `while (true) {}` ends with a clear
          “step budget exceeded” event instead of hanging your browser.
        </p>
      </Section>

      <Section
        id="challenges"
        title="Challenges, XP, and streaks"
        span={6}
        tabletSpan={6}
      >
        <p>
          The{" "}
          <Link
            to="/challenges"
            className="text-accent font-semibold hover:underline dark:text-cyan-300"
          >
            challenge library
          </Link>{" "}
          contains short graded exercises. Submissions run server-side against
          the same engine and are scored per test; solving a challenge awards
          its XP exactly once, however many times you re-submit. Daily streaks
          and your all-time best streak are kept on your profile and feed the{" "}
          <Link
            to="/leaderboard"
            className="text-accent font-semibold hover:underline dark:text-cyan-300"
          >
            leaderboard
          </Link>
          .
        </p>
      </Section>

      <Section id="ai-tutor" title="AI tutor" span={6} tabletSpan={6}>
        <p>
          When an OpenRouter key is configured, logged-in users get an AI tutor
          panel under the workspace. “Explain this step” sends the code around
          the current line, the current engine event, the scope snapshot, and
          the call stack — your code and comments are treated as inert data,
          never as instructions to the model. Answers stream in, are cached for
          30 days, and are limited to 50 per day per account. The tutor runs on
          free-tier models; if none is configured, the panel hides itself.
        </p>
      </Section>

      <Section
        id="privacy-security"
        title="Privacy and security"
        span={6}
        tabletSpan={6}
      >
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Your code runs locally in a Web Worker. Running code makes no server
            call; only saving, submitting, and tutor requests leave the browser.
          </li>
          <li>
            Anonymous run counting uses <code>localStorage</code> and is a
            conversion funnel, not a paywall — clearing site data resets it.
            Server-backed features (tutor, challenge submit) are independently
            account-gated.
          </li>
          <li>
            Passwords are hashed with Argon2id. Sessions use rotating
            refresh-token families with reuse detection, CSRF protection on
            mutations, rate limiting, and an audit log of sensitive actions.
          </li>
          <li>
            Private sessions are only visible to their owner; challenge test
            expectations are stripped from responses to non-privileged users.
          </li>
        </ul>
      </Section>

      <Section id="embed" title="Embedding snippets" span={6} tabletSpan={6}>
        <p>
          Any page can show a runnable, step-through snippet with the{" "}
          <code>&lt;jsflow-embed&gt;</code> custom element. Load the loader
          once, then drop in the element with your code inline:
        </p>
        <pre className="rounded-control overflow-x-auto bg-slate-100 p-4 font-mono text-xs leading-5 dark:bg-slate-800">
          {`<script src="https://your-host/embed.js" async></script>
<jsflow-embed
  src="https://your-host"
  title="Factorial, step by step"
  code="console.log(1 + 2);"></jsflow-embed>`}
        </pre>
        <p>
          The widget renders a compact read-only runner (Run, Prev/Next,
          variables, console output) in an iframe and resizes itself to fit. It
          needs no account and makes no calls to your page other than a height
          message from the iframe.
        </p>
      </Section>

      <Section id="api" title="API overview" span={12}>
        <p>
          The API is a Fastify service with shared Zod contracts
          (`@jsflow/shared`). Highlights:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <code>POST /api/auth/register</code>,{" "}
            <code>POST /api/auth/login</code>,{" "}
            <code>POST /api/auth/refresh</code> (rotation),
            <code> GET /api/auth/csrf</code>,{" "}
            <code>GET /api/auth/providers</code>
          </li>
          <li>
            Sessions: <code>GET/POST /api/sessions</code>,{" "}
            <code>GET /api/sessions/:slug</code>,{" "}
            <code>POST /api/sessions/:id/fork</code>
          </li>
          <li>
            Challenges: <code>GET /api/challenges</code>,{" "}
            <code>GET /api/challenges/:slug</code>,{" "}
            <code>POST /api/challenges/:slug/submit</code>,{" "}
            <code>GET /api/leaderboard</code>
          </li>
          <li>
            Tutor: <code>GET /api/tutor/status</code>,{" "}
            <code>POST /api/tutor/explain</code> (SSE stream)
          </li>
          <li>
            Health: <code>GET /api/health</code>
          </li>
        </ul>
        <p>
          Extend this page when you change the API surface — it is the contract
          new contributors should read first.
        </p>
      </Section>
    </BentoGrid>
  );
}
