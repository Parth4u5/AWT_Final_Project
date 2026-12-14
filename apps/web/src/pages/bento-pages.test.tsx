import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import ContactUs from "./ContactUs";
import HowItWorks from "./HowItWorks";
import Lessons from "./Lessons";

function tileOf(element: Element): HTMLElement {
  let node: Element | null = element;
  while (node && !node.className.includes("rounded-tile")) {
    node = node.parentElement;
  }
  if (!node) throw new Error("no tile ancestor found");
  return node as HTMLElement;
}

describe("bento conversion: HowItWorks", () => {
  it("places steps in span tiles and the scope callout full width", () => {
    render(<HowItWorks />);

    const stepTile = tileOf(
      screen.getByRole("heading", { name: "1) Parse Your Code" }),
    );
    expect(stepTile.className).toContain("lg:col-span-4");
    expect(stepTile.className).toContain("md:col-span-3");

    const scopeTile = tileOf(
      screen.getByRole("heading", { name: "Current Scope" }),
    );
    expect(scopeTile.className).toContain("lg:col-span-12");
    expect(scopeTile.className).toContain("bg-amber-50");
  });
});

describe("bento conversion: Lessons", () => {
  it("splits each lesson into code and questions tiles that still score", () => {
    render(
      <MemoryRouter>
        <Lessons />
      </MemoryRouter>,
    );

    const codeTile = tileOf(
      screen.getByRole("heading", { name: "Variables and scope" }),
    );
    expect(codeTile.tagName).toBe("SECTION");
    expect(codeTile.className).toContain("lg:col-span-7");

    const questionsTile = tileOf(
      screen.getByText("What does the program print?"),
    );
    expect(questionsTile.className).toContain("lg:col-span-5");
    // Questions stay associated with the lesson heading as their own region.
    expect(questionsTile.tagName).toBe("SECTION");
    expect(questionsTile.getAttribute("aria-labelledby")).toBe("scope-title");

    fireEvent.click(within(questionsTile).getByLabelText("20"));
    fireEvent.click(
      within(questionsTile).getByLabelText("only double's own parameter"),
    );
    fireEvent.click(
      within(questionsTile).getByRole("button", { name: "Check answers" }),
    );
    expect(within(questionsTile).getByText("2 of 2 correct")).toBeTruthy();
  });
});

describe("bento conversion: Contact", () => {
  it("places the form in a dominant tile with help tiles beside it", () => {
    render(
      <MemoryRouter>
        <ContactUs />
      </MemoryRouter>,
    );

    const formTile = tileOf(screen.getByPlaceholderText("Your name"));
    expect(formTile.className).toContain("lg:col-span-7");
    expect(formTile.querySelector("form")).toBeTruthy();

    const helpTile = tileOf(
      screen.getByRole("heading", { name: "Quick Help" }),
    );
    expect(helpTile.className).toContain("lg:col-span-5");

    const emailTile = tileOf(screen.getByText("jerry8u555@gmail.com"));
    expect(emailTile.className).toContain("lg:col-span-6");
  });
});
