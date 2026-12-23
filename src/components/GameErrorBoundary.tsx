import { Component, type ErrorInfo, type ReactNode } from "react";

interface State {
  failed: boolean;
}

export class GameErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("PULSE LOCK crashed", error, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="fixed inset-0 flex h-dvh flex-col items-center justify-center gap-5 bg-background px-6 text-center">
        <h1 className="font-display text-3xl font-black tracking-[0.2em] text-primary text-glow">
          PULSE LOCK
        </h1>
        <p className="max-w-xs text-sm text-muted-foreground">
          The game hit a glitch. Restart to jump back in.
        </p>
        <button
          type="button"
          onClick={() => this.setState({ failed: false })}
          className="rounded-full bg-primary px-8 py-3 font-display text-sm font-bold tracking-[0.25em] text-primary-foreground box-glow"
        >
          RESTART
        </button>
      </div>
    );
  }
}
