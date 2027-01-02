import { Component, type ErrorInfo, type ReactNode } from "react";
import { WebsiteBrand } from "./layout/WebsiteBrand";

export class AppErrorBoundary extends Component<{children: ReactNode}, {failed: boolean}> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) console.error("KiasuJobs render error", error, info.componentStack);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="website flex items-center justify-center px-5 py-12">
      <section className="web-panel max-w-lg w-full"><WebsiteBrand/><h1 className="mt-6 text-2xl font-bold">Something went wrong</h1><p className="mt-3 text-muted">Reload the website and try again. If the problem continues, share the error from your browser or terminal with the developer.</p><div className="mt-6 flex flex-wrap gap-3"><button className="site-button site-button-primary" onClick={()=>window.location.reload()}>Reload page</button><a className="site-button site-button-secondary" href="/">Back to home</a></div></section>
    </main>;
  }
}
