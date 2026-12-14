import { ArrowRight, CheckCircle2, XCircle } from "lucide-react";
import { Fragment, useState } from "react";
import { Link } from "react-router";

import { BentoGrid, Tile } from "../components/ui/bento";
import { encodeShareCode } from "../lib/share-link";

interface LessonQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface Lesson {
  id: string;
  title: string;
  intro: string[];
  code: string;
  tryLabel: string;
  questions: LessonQuestion[];
}

const LESSONS: Lesson[] = [
  {
    id: "scope",
    title: "Variables and scope",
    intro: [
      "Variables hold values at a moment in time. When a function runs, it gets its own scope: parameters and local variables live there, shadow outer names, and disappear when the function returns.",
      "Open the preset, run it, and step through: watch `n` change inside each call while the outer `value` stays untouched until the assignment on the last line.",
    ],
    code: `let value = 10;
function double(n) {
  n = n * 2;
  return n;
}
value = double(value);
console.log(value);`,
    tryLabel: "Try it: scope of a parameter",
    questions: [
      {
        id: "scope-q1",
        prompt: "What does the program print?",
        options: ["10", "20", "5"],
        correctIndex: 1,
        explanation:
          "double(10) doubles its own parameter copy to 20, returns it, and the outer assignment stores 20 in value.",
      },
      {
        id: "scope-q2",
        prompt: "Inside double(), changing n affects…",
        options: [
          "the caller's variables directly",
          "only double's own parameter",
          "nothing — parameters are read-only",
        ],
        correctIndex: 1,
        explanation:
          "Parameters are fresh local bindings per call. Reassigning one never writes back to the caller.",
      },
    ],
  },
  {
    id: "loops",
    title: "Loops and accumulation",
    intro: [
      "Accumulation is the pattern behind most real programs: keep a running total outside the loop, and update it once per iteration. The total lives in the outer scope, so every pass sees the previous pass's work.",
      "Step through the preset and watch `total` after each iteration — that sequence is the whole algorithm.",
    ],
    code: `let total = 0;
for (let i = 1; i <= 4; i++) {
  total = total + i;
}
console.log(total);`,
    tryLabel: "Try it: accumulate a sum",
    questions: [
      {
        id: "loops-q1",
        prompt: "What is printed at the end?",
        options: ["4", "6", "10"],
        correctIndex: 2,
        explanation: "0+1+2+3+4 = 10. The loop runs while i <= 4, four times.",
      },
      {
        id: "loops-q2",
        prompt: "Why is `total` declared before the loop?",
        options: [
          "So each iteration starts from 0 again",
          "So the running value survives across iterations",
          "Loops cannot see outer variables",
        ],
        correctIndex: 1,
        explanation:
          "Declared outside, total keeps its updated value between iterations. Declared inside, it would reset every pass.",
      },
    ],
  },
  {
    id: "recursion",
    title: "Functions and recursion",
    intro: [
      "A recursive function calls itself with smaller input until a base case stops the descent. Each call gets its own scope and its own stack frame, so `n` is different on every level of the descent.",
      "In the preset, step slowly: factorial(3) waits on factorial(2), which waits on factorial(1) — then the returns unwind, multiplying as they go.",
    ],
    code: `function factorial(n) {
  if (n <= 1) return 1;
  return n * factorial(n - 1);
}
console.log(factorial(3));`,
    tryLabel: "Try it: trace recursion",
    questions: [
      {
        id: "recursion-q1",
        prompt: "What does factorial(3) print?",
        options: ["3", "6", "9"],
        correctIndex: 1,
        explanation:
          "3 × 2 × 1 = 6. Each level multiplies its own n by the result of the next level down.",
      },
      {
        id: "recursion-q2",
        prompt: "What stops the recursion?",
        options: [
          "The base case `if (n <= 1) return 1;`",
          "The call stack running out of room",
          "console.log at the bottom",
        ],
        correctIndex: 0,
        explanation:
          "Without a base case the calls would descend forever. At n = 1 the function returns 1 immediately, and the waiting frames unwind.",
      },
    ],
  },
];

export default function Lessons() {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  return (
    <BentoGrid as="main" className="py-10 md:py-14">
      <Tile span={12} className="p-6 md:p-8">
        <h1 className="font-display text-4xl leading-[1.05] font-bold tracking-tight text-slate-900 md:text-5xl dark:text-white">
          Interactive lessons
        </h1>
        <p className="mt-4 max-w-2xl text-base text-slate-700 dark:text-slate-200">
          Short, guided traces. Open each preset in the playground, run it, and
          step through slowly — then answer the checkpoint questions below from
          what you saw.
        </p>
      </Tile>

      {LESSONS.map((lesson) => {
        const isChecked = checked[lesson.id] ?? false;
        const correctCount = lesson.questions.filter(
          (q) => answers[q.id] === q.correctIndex,
        ).length;
        return (
          <Fragment key={lesson.id}>
            <Tile
              as="section"
              span={7}
              tabletSpan={6}
              className="reveal p-6 md:p-8"
              aria-labelledby={`${lesson.id}-title`}
            >
              <h2
                id={`${lesson.id}-title`}
                className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white"
              >
                {lesson.title}
              </h2>
              {lesson.intro.map((paragraph) => (
                <p
                  key={paragraph.slice(0, 32)}
                  className="mt-3 text-sm leading-6 text-slate-700 dark:text-slate-200"
                >
                  {paragraph}
                </p>
              ))}
              <pre className="rounded-control mt-4 overflow-x-auto bg-slate-100 p-4 font-mono text-sm leading-6 text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                {lesson.code}
              </pre>
              <Link
                to={`/playground?code=${encodeShareCode(lesson.code)}`}
                className="text-accent mt-4 inline-flex items-center gap-1.5 text-sm font-semibold hover:underline dark:text-cyan-300"
              >
                {lesson.tryLabel}
                <ArrowRight size={14} aria-hidden />
              </Link>
            </Tile>

            <Tile
              as="section"
              span={5}
              tabletSpan={6}
              className="p-6 md:p-8"
              aria-labelledby={`${lesson.id}-title`}
            >
              <div className="space-y-5">
                {lesson.questions.map((question) => {
                  const isCorrect =
                    answers[question.id] === question.correctIndex;
                  return (
                    <fieldset key={question.id}>
                      <legend className="text-sm font-semibold text-slate-900 dark:text-white">
                        {question.prompt}
                      </legend>
                      <div className="mt-2 space-y-1.5">
                        {question.options.map((option, optionIndex) => (
                          <label
                            key={option}
                            className="rounded-control flex cursor-pointer items-center gap-2 bg-slate-100 px-3 py-2 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <input
                              type="radio"
                              name={question.id}
                              checked={answers[question.id] === optionIndex}
                              onChange={() =>
                                setAnswers((prev) => ({
                                  ...prev,
                                  [question.id]: optionIndex,
                                }))
                              }
                            />
                            <span>{option}</span>
                          </label>
                        ))}
                      </div>
                      {isChecked ? (
                        <p
                          className={`mt-2 flex items-start gap-1.5 text-sm ${
                            isCorrect
                              ? "text-emerald-700 dark:text-emerald-300"
                              : "text-rose-700 dark:text-rose-300"
                          }`}
                        >
                          {isCorrect ? (
                            <CheckCircle2
                              size={16}
                              aria-hidden
                              className="mt-0.5 shrink-0"
                            />
                          ) : (
                            <XCircle
                              size={16}
                              aria-hidden
                              className="mt-0.5 shrink-0"
                            />
                          )}
                          <span>
                            {isCorrect ? "Correct. " : "Not quite. "}
                            {question.explanation}
                          </span>
                        </p>
                      ) : null}
                    </fieldset>
                  );
                })}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setChecked((prev) => ({ ...prev, [lesson.id]: true }))
                  }
                  className="rounded-control bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110"
                >
                  Check answers
                </button>
                {isChecked ? (
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {correctCount} of {lesson.questions.length} correct
                  </p>
                ) : null}
              </div>
            </Tile>
          </Fragment>
        );
      })}
    </BentoGrid>
  );
}
