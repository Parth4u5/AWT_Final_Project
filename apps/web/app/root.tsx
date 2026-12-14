import { type ReactNode, useEffect, useSyncExternalStore } from "react";
import {
  Links,
  type LinksFunction,
  Meta,
  type MetaFunction,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
} from "react-router";

import { initAuthSession } from "../src/api/Client";
import { AsciiBackground } from "../src/components/AsciiBackground";
import { ErrorBoundary } from "../src/components/ErrorBoundary";
import { Footer } from "../src/components/Footer";
import Navbar from "../src/components/Navbar";
import { PwaInstallPrompt } from "../src/components/PwaInstallPrompt";
import { ConfirmProvider } from "../src/components/ui/confirm-dialog";
import { Toaster } from "../src/components/ui/toaster";
import { LanguageProvider } from "../src/i18n/index";
import stylesheet from "../src/index.css?url";
import { initAnalytics } from "../src/utils/analytics";

// React Router requires this export beside the root component.
// eslint-disable-next-line react-refresh/only-export-components
export const links: LinksFunction = () => [
  { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
  { rel: "manifest", href: "/manifest.webmanifest" },
  { rel: "stylesheet", href: stylesheet },
];

// Replace with the production origin (human step at deploy time, 7.11).
const SITE_ORIGIN = "https://jsflow-visualizer.vercel.app";
const SITE_DESCRIPTION =
  "Visualize JavaScript execution step by step: variable state, scope, call stack, and console output stay in sync at every step. Includes examples, graded challenges, and an AI tutor.";

// eslint-disable-next-line react-refresh/only-export-components
export const meta: MetaFunction = () => [
  { title: "JS Flow Visualizer — See JavaScript execute, step by step" },
  { name: "description", content: SITE_DESCRIPTION },
  { property: "og:type", content: "website" },
  { property: "og:site_name", content: "JS Flow Visualizer" },
  { property: "og:title", content: "JS Flow Visualizer" },
  { property: "og:description", content: SITE_DESCRIPTION },
  { property: "og:url", content: `${SITE_ORIGIN}/` },
  {
    property: "og:image",
    content: `${SITE_ORIGIN}/screenshots/playground.png`,
  },
  { name: "twitter:card", content: "summary_large_image" },
  { name: "twitter:title", content: "JS Flow Visualizer" },
  { name: "twitter:description", content: SITE_DESCRIPTION },
  {
    name: "twitter:image",
    content: `${SITE_ORIGIN}/screenshots/playground.png`,
  },
];

const jsonLd = JSON.stringify([
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "JS Flow Visualizer",
    url: `${SITE_ORIGIN}/`,
    description: SITE_DESCRIPTION,
  },
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "JS Flow Visualizer",
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description: SITE_DESCRIPTION,
  },
]);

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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd }}
        />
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
  const { pathname } = useLocation();
  // The embed route renders inside third-party iframes: no site chrome.
  const isEmbed = pathname === "/embed";
  const darkMode = useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  useEffect(() => {
    void initAuthSession();
    initAnalytics();
    // Offline support ships only in production builds; in dev the worker
    // would fight Vite's HMR client.
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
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
      <LanguageProvider>
        <ConfirmProvider>
          {isEmbed ? null : <AsciiBackground />}
          {isEmbed ? null : (
            <Navbar darkMode={darkMode} onToggleTheme={toggleTheme} />
          )}
          {/* Spacer for the fixed navbar tile: top-4 (16px) + ~52px bar
              height + breathing room ≈ pt-20. Pages keep their own padding
              below this. */}
          {isEmbed ? null : <div aria-hidden className="h-[76px] sm:h-20" />}
          {isEmbed ? null : <PwaInstallPrompt />}
          <Outlet />
          {isEmbed ? null : (
            <div className="mx-auto w-full max-w-[1600px] px-4 pb-10 sm:px-6 lg:px-10">
              <Footer />
            </div>
          )}
          <Toaster />
        </ConfirmProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
