import { describe, expect, it } from "vitest";

import { PlaybackController } from "./PlaybackController";

const result = {
  events: [
    { seq: 0, type: "assign", line: 1, column: 0, action: "Set x" },
    { seq: 1, type: "assign", line: 2, column: 0, action: "Set y" },
    { seq: 2, type: "log", line: 3, column: 0, action: "Console output" },
  ],
  output: [],
  globals: {},
  stats: { steps: 3, durationMs: 1 },
};

describe("PlaybackController", () => {
  it("steps through events and exposes a cursor", () => {
    const controller = new PlaybackController();
    controller.load(result as never);

    expect(controller.cursor).toBe(0);
    controller.step();
    expect(controller.cursor).toBe(1);
    controller.seek(2);
    expect(controller.cursor).toBe(2);
    controller.reset();
    expect(controller.cursor).toBe(0);
  });

  it("emits a fresh snapshot object per change (React setState contract)", () => {
    const controller = new PlaybackController();
    controller.load(result as never);
    const seen: Array<{ cursor: number; speed: unknown; playing: boolean }> =
      [];
    controller.subscribe((snapshot) => seen.push({ ...snapshot }));

    controller.step();
    controller.setSpeed(4);
    controller.reset();

    expect(seen).toHaveLength(3);
    expect(seen[0]).toMatchObject({ cursor: 1, speed: 1 });
    expect(seen[1]).toMatchObject({ cursor: 1, speed: 4 });
    expect(seen[2]).toMatchObject({ cursor: 0, speed: 4 });
    // Earlier snapshots must not be rewritten by later mutations.
    expect(seen[0]?.speed).toBe(1);
  });

  it("hands subscribers a new snapshot reference on every change", () => {
    const controller = new PlaybackController();
    controller.load(result as never);
    const snapshots: unknown[] = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot));

    controller.step();
    controller.setSpeed(2);

    expect(snapshots).toHaveLength(2);
    expect(snapshots[0]).not.toBe(snapshots[1]);
    expect(snapshots[1]).toBe(controller.snapshot);
  });

  it("clamps seeks to the event stream", () => {
    const controller = new PlaybackController();
    controller.load(result as never);

    controller.seek(999);
    expect(controller.cursor).toBe(2);
    controller.seek(-5);
    expect(controller.cursor).toBe(0);
  });

  it("notifies subscribers on state changes", () => {
    const controller = new PlaybackController();
    controller.load(result as never);
    let notifications = 0;
    const unsubscribe = controller.subscribe(() => {
      notifications += 1;
    });

    controller.step();
    expect(notifications).toBe(1);
    unsubscribe();
    controller.step();
    expect(notifications).toBe(1);
  });
});
