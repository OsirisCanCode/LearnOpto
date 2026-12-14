import { Component, ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

type State = { failed: boolean };

/**
 * Last line of defence for a crash while rendering a page: show a way out instead of a blank screen.
 * `resetKey` (the current path) clears the error when the user navigates elsewhere.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Page crashed:", error);
  }

  componentDidUpdate(previous: { resetKey: string }) {
    if (previous.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="min-h-[60dvh] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertTriangle className="h-8 w-8 text-destructive" />
        <h1 className="font-poppins text-lg font-semibold text-foreground">Something went wrong on this page</h1>
        <p className="max-w-sm text-sm text-muted-foreground">Reloading usually fixes it. Your saved resources and history are safe.</p>
        <div className="mt-2 flex gap-2">
          <button
            onClick={() => window.location.reload()}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Reload page
          </button>
          <a href="/" className="rounded-xl border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted">
            Go home
          </a>
        </div>
      </div>
    );
  }
}
