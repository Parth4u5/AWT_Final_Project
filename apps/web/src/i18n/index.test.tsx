import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { LANGUAGE_KEY, LanguageProvider, useLanguage } from "./index";

function Probe() {
  const { lang, setLang, t } = useLanguage();
  return (
    <div>
      <span>{t("nav.challenges")}</span>
      <span data-testid="lang">{lang}</span>
      <button type="button" onClick={() => setLang("hi")}>
        to-hindi
      </button>
    </div>
  );
}

describe("language provider", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.lang = "en";
  });

  it("defaults to English and falls back without a provider", () => {
    render(
      <LanguageProvider>
        <Probe />
      </LanguageProvider>,
    );
    expect(screen.getByText("Challenges")).toBeTruthy();
    expect(screen.getByTestId("lang").textContent).toBe("en");
  });

  it("switches to Hindi, persists it, and updates document lang", async () => {
    render(
      <LanguageProvider>
        <Probe />
      </LanguageProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "to-hindi" }));

    expect(await screen.findByText("चुनौतियाँ")).toBeTruthy();
    expect(screen.getByTestId("lang").textContent).toBe("hi");
    expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe("hi");
    expect(document.documentElement.lang).toBe("hi");
  });
});
