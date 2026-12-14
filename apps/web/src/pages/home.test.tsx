import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import Home from "./Home";

function renderHome() {
  return render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>,
  );
}

describe("Home (pure-bento sample)", () => {
  it("renders the hero as a dominant tile and the preview as a dark tile", () => {
    renderHome();

    const heading = screen.getByRole("heading", {
      level: 1,
      name: "JS Flow Visualizer",
    });
    const heroTile = heading.closest("section");
    expect(heroTile?.className).toContain("rounded-tile");
    expect(heroTile?.className).toContain("lg:col-span-8");

    const preview = screen.getByRole("complementary", {
      name: "Interactive preview of the visualizer",
    });
    expect(preview.className).toContain("lg:col-span-4");
    expect(preview.className).toContain("bg-surface-dark");
  });

  it("steps the interactive preview when a code line is clicked", () => {
    renderHome();

    const lines = screen.getAllByRole("button", { pressed: false });
    const pressed = screen.getByRole("button", { pressed: true });
    expect(pressed.textContent).toContain("console.log(factorial(5));");
    expect(lines).toHaveLength(4);

    const firstLine = lines[0];
    expect(firstLine).toBeDefined();
    fireEvent.click(firstLine as HTMLElement);
    const nowPressed = screen.getByRole("button", { pressed: true });
    expect(nowPressed.textContent).toContain("function factorial(n) {");
    expect(
      screen.getByText("Define factorial — nothing runs yet."),
    ).toBeTruthy();
  });

  it("keeps anonymous CTAs and leaves the footer to the shared shell", () => {
    renderHome();

    expect(
      screen.getByRole("link", { name: /login/i }).getAttribute("href"),
    ).toBe("/login");
    expect(
      screen.getByRole("link", { name: /register/i }).getAttribute("href"),
    ).toBe("/register");
    // The global Footer (root layout) owns the footer now.
    expect(screen.queryByRole("contentinfo")).toBeNull();
  });
});
