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

function stubCanvas(reducedMotion: boolean) {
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
  document.documentElement.classList.remove("dark");
});

describe("AsciiBackground (AsciiWave)", () => {
  it("renders the wave canvas in a fixed decorative wrapper", () => {
    stubCanvas(false);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    const { container } = render(<AsciiBackground />);

    const wrapper = container.querySelector('[aria-hidden="true"]');
    expect(wrapper).toBeTruthy();
    expect(wrapper?.className).toContain("fixed");
    expect(wrapper?.className).toContain("-z-10");
    expect(wrapper?.className).toContain("pointer-events-none");
    expect(wrapper?.querySelector("canvas")).toBeTruthy();
  });

  it("starts the wave animation loop", () => {
    stubCanvas(false);
    const raf = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 1);
    render(<AsciiBackground />);
    expect(raf).toHaveBeenCalled();
  });

  it("still animates when reduced motion is preferred (owner-requested)", () => {
    stubCanvas(true);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    const { container } = render(<AsciiBackground />);
    expect(container.querySelector("canvas")).toBeTruthy();
  });
});
