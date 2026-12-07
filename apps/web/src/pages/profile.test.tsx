import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import PublicProfilePage from "../../app/routes/profile";

const { fetchPublicProfileApi } = vi.hoisted(() => ({
  fetchPublicProfileApi: vi.fn(),
}));

vi.mock("../api/challengesApi", () => ({ fetchPublicProfileApi }));

function renderProfile() {
  return render(
    <MemoryRouter initialEntries={["/profile/u1"]}>
      <Routes>
        <Route path="/profile/:userId" element={<PublicProfilePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("PublicProfilePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders name, bio and derived XP level", async () => {
    fetchPublicProfileApi.mockResolvedValue({
      user: {
        id: "u1",
        name: "Ada",
        avatarUrl: "",
        bio: "Learning closures",
        role: "user",
        stats: { xp: 450, streak: 3, longestStreak: 9, completedChallenges: 4 },
        createdAt: "2026-01-15T00:00:00.000Z",
      },
    });
    renderProfile();
    expect(await screen.findByText("Ada")).toBeInTheDocument();
    expect(screen.getByText("Learning closures")).toBeInTheDocument();
    // 450 XP -> level 3 (400 XP threshold), 450 XP remaining to level 4.
    expect(screen.getByText("450 XP to level 4")).toBeInTheDocument();
    expect(fetchPublicProfileApi).toHaveBeenCalledWith("u1");
  });

  it("shows a not-found state when the API rejects", async () => {
    fetchPublicProfileApi.mockRejectedValue(new Error("not found"));
    renderProfile();
    expect(await screen.findByText("Profile not found")).toBeInTheDocument();
  });
});
