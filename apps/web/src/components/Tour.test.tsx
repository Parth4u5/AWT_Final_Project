import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Tour, TOUR_SEEN_KEY } from "./Tour";

describe("workspace tour", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.body.innerHTML =
      '<div data-tour="editor"></div><div data-tour="controls"></div><div data-tour="log"></div>';
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("walks anchored steps and persists dismissal on skip", () => {
    const onClose = vi.fn();
    render(<Tour open onClose={onClose} />);

    expect(screen.getByText("Write code here")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Run, step, scrub")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Skip tour" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(TOUR_SEEN_KEY)).toBe("1");
  });

  it("renders nothing when closed", () => {
    const { container } = render(<Tour open={false} onClose={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });
});
