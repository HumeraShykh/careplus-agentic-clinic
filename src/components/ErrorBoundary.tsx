/** Catches render errors so a broken component shows a friendly message with Retry instead of a blank page. */
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props { children: ReactNode; resetKey?: string }
interface State { error: Error | null; key?: string }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, key: this.props.resetKey };
  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }
  static getDerivedStateFromProps(p: Props, s: State): Partial<State> | null {
    return p.resetKey !== s.key ? { error: null, key: p.resetKey } : null; // navigating away clears the error
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn("[CarePlus] page error:", error.message, info.componentStack?.split("\n")[1]?.trim());
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto my-10 max-w-lg rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
        <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-warn-soft text-warn"><AlertTriangle className="size-6" /></div>
        <h2 className="text-lg font-bold">This section could not be displayed</h2>
        <p className="mt-1 text-sm text-muted">Something went wrong while loading this page. Your data is safe. Please try again.</p>
        <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 font-mono text-xs text-muted">{this.state.error.message}</p>
        <div className="mt-5 flex justify-center gap-2">
          <button onClick={() => this.setState({ error: null })} className="hit inline-flex h-11 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-medium text-white cursor-pointer dark:text-[#04201d]"><RotateCcw className="size-4" />Try again</button>
          <button onClick={() => location.reload()} className="hit inline-flex h-11 items-center rounded-xl border border-line px-4 text-sm font-medium cursor-pointer">Reload page</button>
        </div>
      </div>
    );
  }
}
