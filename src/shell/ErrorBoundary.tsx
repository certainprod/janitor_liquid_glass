import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Hides the overlay after a render error instead of breaking JanitorAI.
 * Remount it with a new `key` (e.g. on render-mode change) to retry.
 */
export class ShellErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error): void {
    console.warn('[JanitorAI Liquid Glass] Overlay disabled after render error:', error);
  }

  override render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}
