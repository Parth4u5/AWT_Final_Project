import { Download, X } from "lucide-react";
import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "jsflow:pwaDismissed";

/**
 * Install prompt (Phase 7, 7.1). Shows only when the browser fires
 * `beforeinstallprompt` and the user has not dismissed it before.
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

  if (!deferred || dismissed) return null;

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
      className="ui-card fixed right-4 bottom-4 z-50 flex max-w-xs items-center gap-3 p-4"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">
          Install JS Flow
        </p>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
          Works offline in the playground.
        </p>
      </div>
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
        className="rounded-control shrink-0 p-1.5 text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
