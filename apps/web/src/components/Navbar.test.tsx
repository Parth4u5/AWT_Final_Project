import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import { LanguageProvider } from "../i18n/index";
import Navbar from "./Navbar";

describe("Navbar brand", () => {
  it("hides the wordmark on very small viewports but keeps it from sm up", () => {
    render(
      <MemoryRouter>
        <LanguageProvider>
          <Navbar darkMode={false} onToggleTheme={() => undefined} />
        </LanguageProvider>
      </MemoryRouter>,
    );

    const wordmark = screen.getByText("JS Flow");
    expect(wordmark.className).toContain("hidden");
    expect(wordmark.className).toContain("min-[420px]:inline");
    expect(wordmark.className).not.toContain("lg:hidden");
  });
});
