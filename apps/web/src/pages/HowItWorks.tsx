import {
  BentoGrid,
  type DesktopSpan,
  type TabletSpan,
  Tile,
} from "../components/ui/bento";

const STEP_SPANS: Array<{ span: DesktopSpan; tabletSpan: TabletSpan }> = [
  { span: 4, tabletSpan: 3 },
  { span: 4, tabletSpan: 3 },
  { span: 4, tabletSpan: 6 },
  { span: 6, tabletSpan: 3 },
  { span: 6, tabletSpan: 3 },
];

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
    <BentoGrid className="py-10 md:py-14">
      <Tile span={12} className="p-8 md:p-10">
        <h1 className="font-display text-4xl font-bold tracking-tight text-slate-900 md:text-5xl dark:text-white">
          How Visualization Works
        </h1>

        <p className="mt-4 max-w-3xl text-slate-600 dark:text-slate-300">
          JS Flow Visualizer simulates your code execution in small steps so you
          can understand variable updates and console output clearly.
        </p>
      </Tile>

      {steps.map((item, index) => (
        <Tile
          key={item.title}
          span={STEP_SPANS[index]?.span ?? 12}
          tabletSpan={STEP_SPANS[index]?.tabletSpan ?? 6}
          className="p-5"
        >
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {item.title}
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {item.description}
          </p>
        </Tile>
      ))}

      <Tile
        span={12}
        className="border-amber-200 bg-amber-50 p-5 dark:border-amber-900/60 dark:bg-amber-950/30"
      >
        <h3 className="font-bold text-amber-800 dark:text-amber-300">
          Current Scope
        </h3>
        <p className="mt-2 text-sm text-amber-700 dark:text-amber-200">
          The engine supports beginner and intermediate JavaScript — loops,
          functions, closures, arrays, objects and error handling. Classes,
          async/await and modules are intentionally out of scope and are flagged
          in the editor.
        </p>
      </Tile>
    </BentoGrid>
  );
};

export default HowItWorks;
