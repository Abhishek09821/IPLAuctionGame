import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 comic-pitch-bg text-[#111827]">
          <div className="comic-card max-w-md w-full p-6 text-center space-y-4">
            <div className="font-comic text-4xl text-[#B91C1C]">HOWZAT!</div>
            <p className="text-sm font-semibold text-[#374151]">
              Something unexpected interrupted this screen. Refresh or head back to the pavilion.
            </p>
            {this.state.error?.message && (
              <div className="text-xs font-mono bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-lg p-2 break-words">
                {this.state.error.message}
              </div>
            )}
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                onClick={() => window.location.assign('/')}
                className="comic-btn-bat px-4 py-2 text-xs cursor-pointer"
              >
                Home &amp; Rooms
              </button>
              <button
                onClick={() => window.location.reload()}
                className="comic-btn-crease px-4 py-2 text-xs cursor-pointer"
              >
                Reload
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

