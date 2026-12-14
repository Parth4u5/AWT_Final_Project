import { Link } from "react-router";

import { Tile } from "../../src/components/ui/bento";
import { Workspace } from "../../src/components/Workspace";

const SECOND_CODE = `let a = 0;
let b = 1;
for (let i = 0; i < 5; i++) {
  const next = a + b;
  a = b;
  b = next;
}
console.log(a);`;

/**
 * Comparison mode (Phase 7, 7.3): two independent workspaces side by side
 * at wide widths (stacked below xl), each with its own editor, trace, and
 * playback. Anonymous runs count per panel, exactly as in the playground.
 */
export default function Compare() {
  return (
    <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 lg:px-10">
      <Tile span={12} className="p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Compare two snippets
          </h1>
          <Link
            to="/playground"
            className="text-accent text-sm font-semibold hover:underline dark:text-cyan-300"
          >
            Back to the playground
          </Link>
        </div>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Run both versions and step through their traces side by side. Each run
          counts toward the anonymous free-run limit, just like the playground.
        </p>
      </Tile>
      <div className="mt-4 grid items-start gap-6 xl:grid-cols-2">
        <section aria-label="Snippet A: recursion">
          <h2 className="font-display mb-2 text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
            A — recursion
          </h2>
          <Workspace key="compare-a" />
        </section>
        <section aria-label="Snippet B: iteration">
          <h2 className="font-display mb-2 text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
            B — iteration
          </h2>
          <Workspace key="compare-b" initialCode={SECOND_CODE} />
        </section>
      </div>
    </main>
  );
}
