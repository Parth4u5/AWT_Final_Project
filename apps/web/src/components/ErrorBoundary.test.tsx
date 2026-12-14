import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ErrorBoundary } from "./ErrorBoundary";

const Boom = () => {
  throw new Error("broken component");
};

describe("ErrorBoundary", () => {
  it("shows a helpful panel instead of a white screen", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <ErrorBoundary label="workspace">
        <Boom />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("alert").textContent).toContain("broken component");
    vi.restoreAllMocks();
  });

  it("applies grid span classes to the fallback panel", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <ErrorBoundary
        label="scope inspector"
        className="md:col-span-3 lg:col-span-4"
      >
        <Boom />
      </ErrorBoundary>,
    );

    const alert = screen.getByRole("alert");
    expect(alert.className).toContain("lg:col-span-4");
    expect(alert.className).toContain("md:col-span-3");
    vi.restoreAllMocks();
  });
});
