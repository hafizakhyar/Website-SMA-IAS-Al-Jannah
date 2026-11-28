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
        <div className="flex min-h-screen items-center justify-center bg-[#FAF9F7] p-6 text-[#1C1B18]">
          <div className="w-full max-w-lg rounded-xl border border-[#D6D3CB] bg-white p-6 space-y-4">
            <h1 className="font-serif text-xl font-bold text-[#1C1B18]">
              Terjadi Gangguan Sinkronisasi Data
            </h1>
            <p className="text-sm text-[#4A4740]">
              Aplikasi mendeteksi gangguan saat memproses permintaan penyimpanan. Anda
              dapat memuat ulang tampilan untuk melanjutkan.
            </p>
            <p className="rounded-md bg-[#F4F3F0] p-3 font-mono text-xs text-[#4A4740] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white hover:bg-[#33312C]"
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
