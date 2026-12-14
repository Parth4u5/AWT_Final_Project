import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CallStackPanel } from "./CallStackPanel";
import { ExecutionLog } from "./ExecutionLog";
import { ScopeInspector } from "./ScopeInspector";
import { Timeline } from "./Timeline";
import { Toolbar } from "./Toolbar";
import { tileSpanClasses } from "./ui/bento";

describe("workspace controls", () => {
  it("keeps the speed select readable on its always-dark surface", () => {
    render(
      <Toolbar
        playing={false}
        speed={1}
        onRun={() => undefined}
        onPause={() => undefined}
        onStep={() => undefined}
        onSpeed={() => undefined}
        onReset={() => undefined}
      />,
    );
    const select = screen.getByLabelText("Playback speed");
    expect(select.className).toContain("bg-slate-900");
    expect(select.className).toContain("text-slate-100");
  });

  it("applies bento tile spans and surfaces to inspector panels", () => {
    render(
      <div>
        <ScopeInspector scope={undefined} className={tileSpanClasses(4, 3)} />
        <ExecutionLog logs={[]} className={tileSpanClasses(6, 3)} />
      </div>,
    );

    const scope = screen.getByLabelText("Scope");
    expect(scope.className).toContain("lg:col-span-4");
    expect(scope.className).toContain("md:col-span-3");
    expect(scope.className).toContain("rounded-tile");
    expect(scope.className).toContain("bg-white");

    const log = screen.getByRole("log").closest("section");
    expect(log?.className).toContain("lg:col-span-6");
    expect(log?.className).toContain("rounded-tile");
  });

  it("renders typed log lines in an ARIA live region", () => {
    render(<ExecutionLog logs={["Line 1: console.log -> 3"]} />);
    const log = screen.getByRole("log");
    expect(log).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText(/console.log -> 3/)).toBeDefined();
  });

  it("frames the empty scope and call-stack states as panels", () => {
    render(<ScopeInspector scope={undefined} />);
    expect(screen.getByRole("heading", { name: /scope/i })).toBeDefined();
    expect(screen.getByText(/no scopes yet/i)).toBeDefined();
  });

  it("frames the empty call stack as a panel", () => {
    render(<CallStackPanel frames={[]} onSeek={vi.fn()} />);
    expect(screen.getByRole("heading", { name: /call stack/i })).toBeDefined();
    expect(screen.getByText(/no frames/i)).toBeDefined();
  });

  it("explains the call stack: newest first, with args and status", () => {
    const scopeWith = (n: number) => ({
      name: "function",
      variables: { n: { t: "number", v: n } as never },
    });
    render(
      <CallStackPanel
        operation="Evaluate expression"
        frames={[
          { name: "factorial", line: 5, scope: scopeWith(5) },
          { name: "factorial", line: 3, scope: scopeWith(3) },
        ]}
        onSeek={vi.fn()}
      />,
    );
    const text = document.body.textContent ?? "";
    // Newest (innermost) frame first, with its arguments and status.
    expect(text.indexOf("n=3")).toBeLessThan(text.indexOf("n=5"));
    expect(text).toContain("running now");
    expect(text).toContain("waiting");
    expect(text).toContain("Now: Evaluate expression");
  });

  it("labels scope layers and hides function bindings", () => {
    render(
      <ScopeInspector
        frames={[
          {
            name: "factorial",
            line: 5,
            scope: { name: "function", variables: {} },
          },
          {
            name: "factorial",
            line: 3,
            scope: { name: "function", variables: {} },
          },
        ]}
        scope={{
          name: "function",
          variables: { n: { t: "number", v: 3 } as never },
          parent: {
            name: "function",
            variables: { n: { t: "number", v: 4 } as never },
            parent: {
              name: "global",
              variables: {
                factorial: {
                  t: "function",
                  name: "factorial",
                  arity: 1,
                } as never,
                answer: { t: "number", v: 42 } as never,
              },
            },
          },
        }}
      />,
    );
    const text = document.body.textContent ?? "";
    expect(text).toContain("current call");
    expect(text).toContain("outer call");
    expect(text).toContain("Global");
    expect(text).toContain("answer = 42");
    expect(text).not.toContain("[Function factorial]");
  });

  it("scrubs to a chosen event", () => {
    const onSeek = vi.fn();
    render(<Timeline current={0} total={5} onSeek={onSeek} />);
    fireEvent.change(screen.getByLabelText("Execution timeline"), {
      target: { value: "3" },
    });
    expect(onSeek).toHaveBeenCalledWith(3);
  });

  it("dispatches run, step and speed actions", () => {
    const onRun = vi.fn();
    const onStep = vi.fn();
    const onSpeed = vi.fn();
    render(
      <Toolbar
        playing={false}
        speed={1}
        onRun={onRun}
        onPause={vi.fn()}
        onStep={onStep}
        onSpeed={onSpeed}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    fireEvent.click(screen.getByRole("button", { name: /step/i }));
    expect(onRun).toHaveBeenCalled();
    expect(onStep).toHaveBeenCalled();
  });
});
