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
