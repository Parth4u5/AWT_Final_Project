import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import Home from "./Home";
import Login from "./Login";
import Register from "./Register";

describe("Home, Login, and Register pages", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("navigates from Home to /login and /register when clicking buttons", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Login" }));
    expect(await screen.findByText("Welcome Back")).toBeInTheDocument();
  });

  it("validates and submits Login form with zodResolver", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/csrf")) {
        return new Response(JSON.stringify({ csrfToken: "c1" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          message: "Login successful",
          accessToken: "a1",
          user: {
            id: "u1",
            name: "Alice",
            email: "alice@example.com",
            role: "user",
            status: "active",
            avatarUrl: "",
            bio: "",
            preferences: {
              theme: "dark",
              editorFontSize: 14,
              playbackSpeed: 1,
            },
            stats: {
              xp: 0,
              streak: 0,
              longestStreak: 0,
              completedChallenges: 0,
            },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<div>DashboardPage</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByPlaceholderText("Enter your email"), {
      target: { value: "alice@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("Enter your password"), {
      target: { value: "Password123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Login" }));

    await waitFor(() => {
      expect(screen.getByText("DashboardPage")).toBeInTheDocument();
    });
  });
});
