import { startTransition, StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";

import { initWebSentry } from "../src/utils/sentry";

// Env-gated error tracking: a no-op (and no SDK download) when
// VITE_SENTRY_DSN is unset. Fire-and-forget so it never blocks hydration.
void initWebSentry();

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>,
  );
});
