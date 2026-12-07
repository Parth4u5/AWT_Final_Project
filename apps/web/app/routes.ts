import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("how-it-works", "routes/how-it-works.tsx"),
  route("contact", "routes/contact.tsx"),
  route("docs", "routes/docs.tsx"),
  route("styleguide", "routes/styleguide.tsx"),
  route("playground", "routes/playground.tsx"),
  route("compare", "routes/compare.tsx"),
  route("challenges", "routes/challenges.tsx"),
  route("challenges/:slug", "routes/challenge-detail.tsx"),
  route("leaderboard", "routes/leaderboard.tsx"),
  route("profile/:userId", "routes/profile.tsx"),
  route("dashboard", "routes/dashboard.tsx"),
  route("admin", "routes/admin.tsx"),
  route("login", "routes/login.tsx"),
  route("register", "routes/register.tsx"),
  route("lessons", "routes/lessons.tsx"),
  route("offline", "routes/offline.tsx"),
  route("embed", "routes/embed.tsx"),
] satisfies RouteConfig;
