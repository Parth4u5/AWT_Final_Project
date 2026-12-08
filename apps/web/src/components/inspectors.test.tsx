import type { EngineValue, ScopeSnapshot } from "@jsflow/engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CallStackPanel } from "./CallStackPanel";
import { ScopeInspector } from "./ScopeInspector";
import { WatchPanel } from "./WatchPanel";

const num = (v: number): EngineValue => ({ t: "number", v });
const scope: ScopeSnapshot = {
  name: "function",
  variables: { x: num(1), y: num(2) },
  parent: { name: "global", variables: { z: num(3) } },
};

describe("inspectors", () => {
  it("renders the scope chain with shadowing", () => {
    render(<ScopeInspector scope={scope} changed={new Set(["y"])} />);
    expect(screen.getByText(/function — current call/)).toBeDefined();
    expect(screen.getByText("Global")).toBeDefined();
    expect(screen.getByText(/y =/)).toBeDefined();
  });

  it("lets a frame click seek to its line", () => {
    const onSeek = vi.fn();
    render(
      <CallStackPanel
        frames={[{ name: "factorial", line: 4, scope }]}
        onSeek={onSeek}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /factorial/i }));
    expect(onSeek).toHaveBeenCalledWith(4);
  });

  it("pins watched variables", () => {
    const onRemove = vi.fn();
    render(
      <WatchPanel
        variables={{ x: num(1), y: num(2) }}
        watch={["x"]}
        onAdd={vi.fn()}
        onRemove={onRemove}
      />,
    );
    expect(screen.getAllByText(/x =/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/y =/)).toBeNull();
  });
});
