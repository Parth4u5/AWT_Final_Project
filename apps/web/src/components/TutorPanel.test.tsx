import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiClientError } from "../api/Client";
import { fetchTutorStatus, streamTutorExplain } from "../api/tutorApi";
import { TutorPanel } from "./TutorPanel";

vi.mock("../api/tutorApi", () => ({
  fetchTutorStatus: vi.fn(),
  streamTutorExplain: vi.fn(),
}));

const mockedStatus = vi.mocked(fetchTutorStatus);
const mockedStream = vi.mocked(streamTutorExplain);

const baseProps = {
  code: "let x = 1;\nconsole.log(x);",
  line: 2,
  event: { type: "log", line: 2, action: "Console output" },
  scope: { name: "global", variables: {} },
  stack: [{ name: "main", line: 2 }],
  error: null,
};

describe("TutorPanel", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("renders nothing when the tutor is disabled", async () => {
    mockedStatus.mockResolvedValue({ enabled: false, model: "m" });
    render(<TutorPanel {...baseProps} />);
    await waitFor(() => expect(mockedStatus).toHaveBeenCalled());
    expect(
      screen.queryByRole("button", { name: /explain this step/i }),
    ).toBeNull();
  });

  it("streams an explanation with a disclaimer", async () => {
    mockedStatus.mockResolvedValue({ enabled: true, model: "m" });
    mockedStream.mockImplementation(async (_req, callbacks) => {
      callbacks.onDelta("Hello ");
      callbacks.onDelta("tutor");
      return { cached: false, model: "m" };
    });

    render(<TutorPanel {...baseProps} />);
    fireEvent.click(
      await screen.findByRole("button", { name: /explain this step/i }),
    );

    expect(await screen.findByText(/Hello tutor/)).toBeDefined();
    expect(screen.getByText(/AI-generated/)).toBeDefined();
    expect(mockedStream).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "explain-step", line: 2 }),
      expect.anything(),
    );
  });

  it("surfaces tutor errors instead of hanging", async () => {
    mockedStatus.mockResolvedValue({ enabled: true, model: "m" });
    mockedStream.mockRejectedValue(
      new ApiClientError("Provider rate limited", 429),
    );

    render(<TutorPanel {...baseProps} />);
    fireEvent.click(
      await screen.findByRole("button", { name: /explain this step/i }),
    );
    expect(await screen.findByText(/Provider rate limited/)).toBeDefined();
  });

  it("offers why-is-this-wrong only when an engine error is present", async () => {
    mockedStatus.mockResolvedValue({ enabled: true, model: "m" });
    render(
      <TutorPanel {...baseProps} error="ReferenceError: x is not defined" />,
    );
    expect(
      await screen.findByRole("button", { name: /why is this wrong/i }),
    ).toBeDefined();
  });
});
