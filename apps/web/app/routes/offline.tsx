import { Link } from "react-router";

export default function Offline() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col items-center px-4 py-20 text-center">
      <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
        You are offline
      </h1>
      <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
        JS Flow Visualizer caches the playground so you can keep stepping
        through code without a connection. Reconnect to sync your account,
        sessions, and tutor.
      </p>
      <Link
        to="/playground"
        className="rounded-control bg-accent mt-6 inline-flex items-center px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
      >
        Open the playground
      </Link>
    </main>
  );
}
