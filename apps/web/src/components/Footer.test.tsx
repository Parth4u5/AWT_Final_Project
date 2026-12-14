import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import { Footer } from "./Footer";

describe("Footer", () => {
  it("renders the shared footer tile with the original links and tagline", () => {
    const { container } = render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    );

    const footer = screen.getByRole("contentinfo");
    expect(footer.tagName).toBe("FOOTER");
    expect(footer.className).toContain("rounded-tile");
    expect(footer.className).toContain("lg:col-span-12");

    expect(screen.getByText("JS Flow Visualizer")).toBeTruthy();
    expect(
      screen.getByText("Step through JavaScript, one line at a time."),
    ).toBeTruthy();

    const nav = screen.getByRole("navigation", { name: "Footer" });
    const hrefs = Array.from(nav.querySelectorAll("a")).map((a) =>
      a.getAttribute("href"),
    );
    expect(hrefs).toEqual([
      "/how-it-works",
      "/challenges",
      "/leaderboard",
      "/contact",
    ]);
    expect(container).toBeTruthy();
  });
});
