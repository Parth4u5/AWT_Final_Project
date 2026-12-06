import { Download, X } from "lucide-react";
import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "jsflow:pwaDismissed";
const VISITS_KEY = "jsflow:visits";

/**
 * Install prompt (Phase 7, 7.1). Shows only when the browser fires
 * `beforeinstallprompt`, the user has not dismissed it before, and this
 * is at least their second visit — never interrupt a first impression.
 */
export function PwaInstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      return window.localStorage.getItem(DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });

  // Count this visit once per session (initializer + sessionStorage guard
  // keeps StrictMode double-render from inflating the count).
  const [eligible] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      if (!window.sessionStorage.getItem("jsflow:visitCounted")) {
        window.sessionStorage.setItem("jsflow:visitCounted", "1");
        const visits =
          Number.parseInt(window.localStorage.getItem(VISITS_KEY) ?? "0", 10) +
          1;
        window.localStorage.setItem(VISITS_KEY, String(visits));
        return Number.isFinite(visits) && visits >= 2;
      }
      return (
        Number.parseInt(window.localStorage.getItem(VISITS_KEY) ?? "0", 10) >= 2
      );
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setDeferred(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!deferred || dismissed || !eligible) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // Storage unavailable; the prompt simply returns next visit.
    }
  };

  const install = async () => {
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
  };

  return (
    <div
      role="region"
      aria-label="Install JS Flow Visualizer"
      className="bg-accent-soft dark:bg-cyan-950"
    >
      <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:px-10">
        <p className="min-w-0 flex-1 text-sm text-cyan-950 dark:text-cyan-100">
          <span className="font-semibold">Install JS Flow</span>
          <span className="text-cyan-900 dark:text-cyan-200">
            {" "}
            — works offline in the playground.
          </span>
        </p>
        <button
          type="button"
          onClick={() => void install()}
          className="rounded-control bg-accent inline-flex shrink-0 items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white transition hover:brightness-110"
        >
          <Download size={14} aria-hidden />
          Install
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss install prompt"
          className="rounded-control shrink-0 p-1.5 text-cyan-800 transition hover:bg-cyan-900/10 dark:text-cyan-200 dark:hover:bg-cyan-100/10"
        >
          <X size={16} aria-hidden />
        </button>
      </div>
    </div>
  );
}
