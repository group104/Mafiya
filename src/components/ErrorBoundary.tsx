import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error): void {
    console.error('UI ErrorBoundary caught:', error.message);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#060913] px-6 text-center text-[#F4EFE3]">
          <h1 className="font-display text-3xl font-bold">Kutilmagan xatolik yuz berdi</h1>
          <p className="mt-2 max-w-sm text-sm text-[#A2AEC6]">
            Sahifani qayta yuklab ko‘ring.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 h-12 rounded-xl bg-[#D4AF55] px-6 text-sm font-semibold text-[#060913]"
          >
            Qayta yuklash
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
