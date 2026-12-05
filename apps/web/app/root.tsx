import { type ReactNode, useEffect, useSyncExternalStore } from "react";
import {
  Links,
  type LinksFunction,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";

import { initAuthSession } from "../src/api/Client";
import { ErrorBoundary } from "../src/components/ErrorBoundary";
import Navbar from "../src/components/Navbar";
import { ConfirmProvider } from "../src/components/ui/confirm-dialog";
import { Toaster } from "../src/components/ui/toaster";
import stylesheet from "../src/index.css?url";

// React Router requires this export beside the root component.
// eslint-disable-next-line react-refresh/only-export-components
export const links: LinksFunction = () => [
  { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
  { rel: "stylesheet", href: stylesheet },
];

const themeScript = `
  try {
    var saved = localStorage.getItem('theme');
    var dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    if (dark) document.documentElement.classList.add('dark');
  } catch (e) {}
`;

export function Layout({ children }: { children: ReactNode }) {
  return (
    // The inline theme script may add `dark` to <html> before hydration.
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

// The pre-paint theme script in <head> owns the initial class on <html>;
// read it as an external store so the server render (light) hydrates cleanly
// and the toggle below is the only writer.
const subscribeToTheme = (onChange: () => void): (() => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
};

const getThemeSnapshot = (): boolean =>
  document.documentElement.classList.contains("dark");

const getServerThemeSnapshot = (): boolean => false;

export default function App() {
  const darkMode = useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  useEffect(() => {
    void initAuthSession();
  }, []);

  const toggleTheme = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // Storage can be unavailable (private mode); the class toggle stands.
    }
  };

  return (
    <ErrorBoundary label="route">
      <ConfirmProvider>
        <Navbar darkMode={darkMode} onToggleTheme={toggleTheme} />
        <Outlet />
        <Toaster />
      </ConfirmProvider>
    </ErrorBoundary>
  );
}
