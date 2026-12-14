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

  it("starts an animation loop when motion is allowed", () => {
    stubCanvasAndMotion(false);
    const raf = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 1);
    render(<AsciiBackground />);
    expect(raf).toHaveBeenCalled();
  });
});
