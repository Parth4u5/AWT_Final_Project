import { Link } from "react-router";

import { Tile } from "./ui/bento";

/**
 * Shared footer tile (moved verbatim from the Home page footer).
 * Rendered by the root layout on every route except `/embed`.
 */
export function Footer() {
  return (
    <Tile
      as="footer"
      span={12}
      variant="muted"
      className="flex flex-wrap items-center justify-between gap-4 px-6 py-5 text-sm text-slate-500 dark:text-slate-400"
    >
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
    </Tile>
  );
}
