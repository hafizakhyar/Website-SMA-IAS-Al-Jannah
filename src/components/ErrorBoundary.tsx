import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Terjadi kesalahan pada aplikasi.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Portal ErrorBoundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAF9F7] dark:bg-[#171714] p-6 text-[#1C1B18] dark:text-[#F3F2EE]">
          <div className="w-full max-w-lg rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-6 space-y-4">
            <h1 className="font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
              Terjadi Gangguan Sinkronisasi Data
            </h1>
            <p className="text-sm text-[#4A4740] dark:text-[#D5D2CA]">
              Aplikasi mendeteksi gangguan saat memproses permintaan penyimpanan. Anda
              dapat memuat ulang tampilan untuk melanjutkan.
            </p>
            <p className="rounded-md bg-[#F4F3F0] dark:bg-[#252420] p-3 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
            >
              Muat Ulang Tampilan
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
