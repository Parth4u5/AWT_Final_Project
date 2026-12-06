import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";

import { dictionaries, type DictKey, type Lang } from "./dictionaries";

export const LANGUAGE_KEY = "jsflow:lang";
const LANGUAGE_EVENT = "jsflow-lang-change";

export interface LanguageContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: DictKey) => string;
}

function translate(lang: Lang, key: DictKey): string {
  return dictionaries[lang][key] ?? dictionaries.en[key] ?? key;
}

const FALLBACK_CONTEXT: LanguageContextValue = {
  lang: "en",
  setLang: () => undefined,
  t: (key) => translate("en", key),
};

const LanguageContext = createContext<LanguageContextValue>(FALLBACK_CONTEXT);

function subscribeToLanguage(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(LANGUAGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(LANGUAGE_EVENT, onChange);
  };
}

function getLanguageSnapshot(): Lang {
  try {
    return window.localStorage.getItem(LANGUAGE_KEY) === "hi" ? "hi" : "en";
  } catch {
    return "en";
  }
}

/**
 * Language state as an external store over localStorage — the same
 * hydration-safe pattern as the theme store in root.tsx: the server
 * renders English, the client adopts the saved choice after hydration.
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(
    subscribeToLanguage,
    getLanguageSnapshot,
    (): Lang => "en",
  );

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    try {
      window.localStorage.setItem(LANGUAGE_KEY, next);
    } catch {
      // Storage unavailable; language simply resets on reload.
    }
    window.dispatchEvent(new Event(LANGUAGE_EVENT));
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      setLang,
      t: (key: DictKey) => translate(lang, key),
    }),
    [lang, setLang],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

/** Safe outside a provider (falls back to English), so tests need no setup. */
// eslint-disable-next-line react-refresh/only-export-components
export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

// eslint-disable-next-line react-refresh/only-export-components
export function useT(): LanguageContextValue["t"] {
  return useContext(LanguageContext).t;
}
