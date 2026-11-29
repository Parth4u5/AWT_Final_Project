import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast: "rounded-card border border-slate-200 dark:border-slate-700",
        },
      }}
    />
  );
}
