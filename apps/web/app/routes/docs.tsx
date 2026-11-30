export default function Docs() {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-display font-display">Documentation</h1>
      <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
        The visualizer interprets a supported subset of JavaScript:
        declarations, expressions, loops, functions, closures, arrays/objects
        and error handling. Unsupported constructs (classes, async, modules) are
        flagged in the editor. See the engine deviation list in
        packages/engine/README.md.
      </p>
    </main>
  );
}
