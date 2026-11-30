const HowItWorks = () => {
  const steps = [
    {
      title: "1) Parse Your Code",
      description:
        "Your JavaScript is parsed into a real syntax tree. The workspace interpreter understands loops, functions, closures and scopes — and flags constructs it cannot run.",
    },
    {
      title: "2) Walk the Syntax Tree",
      description:
        "The interpreter walks the real syntax tree, so loops, functions, closures and scopes are understood — not just individual lines.",
    },
    {
      title: "3) Execute Safely",
      description:
        "A sandboxed interpreter evaluates expressions in an isolated scope chain. It never touches the browser or runs new Function.",
    },
    {
      title: "4) Build Execution Timeline",
      description:
        "Each simulated instruction becomes a visualization step with line number, action text, and current variables snapshot.",
    },
    {
      title: "5) Show Logs & Flow",
      description:
        "The dashboard displays the timeline and console outputs so you can move forward/backward and inspect how values change.",
    },
  ];

  return (
    <div className="min-h-[82vh] py-10">
      <div className="mx-auto max-w-4xl rounded-3xl border border-slate-200/70 bg-white/80 p-8 shadow-lg backdrop-blur-sm md:p-10 dark:border-slate-800 dark:bg-slate-900/75">
        <p className="mb-3 inline-flex rounded-full bg-cyan-100 px-3 py-1 text-xs font-semibold tracking-wide text-cyan-700 uppercase dark:bg-cyan-900/50 dark:text-cyan-200">
          Learning Guide
        </p>

        <h1 className="text-3xl font-black text-slate-900 md:text-5xl dark:text-white">
          How Visualization Works
        </h1>

        <p className="mt-4 text-slate-600 dark:text-slate-300">
          JS Flow Visualizer simulates your code execution in small steps so you
          can understand variable updates and console output clearly.
        </p>

        <div className="mt-8 space-y-4">
          {steps.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {item.title}
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                {item.description}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-900/60 dark:bg-amber-950/30">
          <h3 className="font-bold text-amber-800 dark:text-amber-300">
            Current Scope
          </h3>
          <p className="mt-2 text-sm text-amber-700 dark:text-amber-200">
            The engine supports beginner and intermediate JavaScript — loops,
            functions, closures, arrays, objects and error handling. Classes,
            async/await and modules are intentionally out of scope and are
            flagged in the editor.
          </p>
        </div>
      </div>
    </div>
  );
};

export default HowItWorks;
