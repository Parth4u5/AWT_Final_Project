import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AsciiBackground } from "./AsciiBackground";

const fakeCtx = {
  fillText: vi.fn(),
  clearRect: vi.fn(),
  fillStyle: "",
  font: "",
  textAlign: "",
  textBaseline: "",
  globalAlpha: 1,
};

function stubCanvasAndMotion(reducedMotion: boolean) {
  HTMLCanvasElement.prototype.getContext = vi.fn(
    () => fakeCtx,
  ) as unknown as HTMLCanvasElement["getContext"];
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: reducedMotion && query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      onchange: null,
      dispatchEvent: vi.fn(),
    }),
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AsciiBackground", () => {
  it("renders a decorative fixed canvas behind the page", () => {
    stubCanvasAndMotion(true);
    const { container } = render(<AsciiBackground />);
    const canvas = container.querySelector("canvas");
    expect(canvas).toBeTruthy();
    expect(canvas?.getAttribute("aria-hidden")).toBe("true");
    expect(canvas?.className).toContain("fixed");
    expect(canvas?.className).toContain("-z-10");
    expect(canvas?.className).toContain("pointer-events-none");
  });

  it("does not start an animation loop when reduced motion is preferred", () => {
    stubCanvasAndMotion(true);
    const raf = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 1);
    render(<AsciiBackground />);
    expect(raf).not.toHaveBeenCalled();
  });

  it("streams glyphs downward between frames (rain, not a static field)", () => {
    stubCanvasAndMotion(false);
    fakeCtx.fillText.mockClear();
    let frameCb: FrameRequestCallback | undefined;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      frameCb = cb;
      return 1;
    });
    render(<AsciiBackground />);
    expect(frameCb).toBeDefined();

    const topByColumn = () => {
      const tops = new Map<number, number>();
      for (const call of fakeCtx.fillText.mock.calls) {
        const [x, y] = [call[0] as number, call[2] as number];
        const prev = tops.get(x);
        if (prev === undefined || y < prev) tops.set(x, y);
      }
      return tops;
    };

    frameCb?.(100);
    const firstTops = topByColumn();
    fakeCtx.fillText.mockClear();

    // Advance ~3s of frames: rain segments stream downward, so most
    // columns' topmost glyph sits rows lower than at the first frame.
    // (A static field redraws at identical positions every frame.)
    for (let t = 200; t <= 3100; t += 100) {
      frameCb?.(t);
      fakeCtx.fillText.mockClear();
    }
    frameCb?.(3200);
    const lastTops = topByColumn();

    expect(firstTops.size).toBeGreaterThan(0);
    expect(lastTops.size).toBeGreaterThan(0);
    let descended = 0;
    for (const [x, top] of firstTops) {
      const last = lastTops.get(x);
      if (last !== undefined && last > top + 40) descended++;
    }
    expect(descended).toBeGreaterThanOrEqual(3);
  });

  it("starts an animation loop when motion is allowed", () => {
    stubCanvasAndMotion(false);
    const raf = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 1);
    render(<AsciiBackground />);
    expect(raf).toHaveBeenCalled();
  });
});
