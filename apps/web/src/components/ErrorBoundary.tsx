import { Component, type ErrorInfo, type ReactNode } from "react";

import { cn } from "../lib/cn";
import { captureWebSentryException } from "../utils/sentry";

interface Props {
  children: ReactNode;
  label: string;
  /** Extra classes on the fallback panel (e.g. bento spans in Workspace). */
  className?: string;
}

interface State {
  error: Error | null;
}

/** Route/workspace boundary: a crash shows a helpful panel, never a white screen. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`${this.props.label} crashed`, error, info.componentStack);
    captureWebSentryException(error, {
      componentStack: info.componentStack,
    });
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div
          role="alert"
          className={cn(
            "rounded-tile border-state-error border p-6",
            this.props.className,
          )}
        >
          <h2 className="text-lg font-semibold">Something went wrong</h2>
          <p className="mt-2 text-sm">{this.state.error.message}</p>
        </div>
      );
    }
    return this.props.children;
  }
}
