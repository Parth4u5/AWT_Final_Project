import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AsciiBackground } from "./AsciiBackground";

const fakeCtx = {
  fillText: vi.fn(),
  fillRect: vi.fn(),
  clearRect: vi.fn(),
  save: vi.fn(),
  restore: vi.fn(),
  setTransform: vi.fn(),
  resetTransform: vi.fn(),
  translate: vi.fn(),
  rotate: vi.fn(),
  scale: vi.fn(),
  createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  fillStyle: "",
  font: "",
  textAlign: "",
  textBaseline: "",
  globalAlpha: 1,
};

function stubCanvas() {
  HTMLCanvasElement.prototype.getContext = vi.fn(
    () => fakeCtx,
  ) as unknown as HTMLCanvasElement["getContext"];
}

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.classList.remove("dark");
});

describe("AsciiBackground (static pattern)", () => {
  it("renders a fixed decorative canvas behind the page", () => {
    stubCanvas();
    const { container } = render(<AsciiBackground />);

    const canvas = container.querySelector("canvas");
    expect(canvas).toBeTruthy();
    expect(canvas?.getAttribute("aria-hidden")).toBe("true");
    expect(canvas?.className).toContain("fixed");
    expect(canvas?.className).toContain("-z-10");
    expect(canvas?.className).toContain("pointer-events-none");
  });

  it("draws the pattern once without starting an animation loop", () => {
    stubCanvas();
    fakeCtx.fillText.mockClear();
    const raf = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 1);
    render(<AsciiBackground />);

    expect(fakeCtx.fillText).toHaveBeenCalled();
    expect(raf).not.toHaveBeenCalled();
  });
});
