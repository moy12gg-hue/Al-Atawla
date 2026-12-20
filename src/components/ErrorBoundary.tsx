import React from 'react';
import { RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Unexpected error',
    };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendlyText = 'حدث خطأ غير متوقع في الاتصال بقاعدة البيانات.';
      if (this.state.message.toLowerCase().includes('quota exceeded')) {
        friendlyText = 'تم تجاوز الحصة اليومية لقاعدة البيانات مؤقتاً، يُرجى المحاولة لاحقاً.';
      } else if (this.state.message.toLowerCase().includes('permission')) {
        friendlyText = 'ليس لديك صلاحية تنفيذ هذه العملية.';
      }

      return (
        <div className="min-h-dvh bg-[#0A0A0A] text-[#F5F2EA] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-[#D4AF37]/30 bg-[#121212] p-6 text-center space-y-4">
            <h1 className="text-xl font-bold text-[#F2D675]">العتاولة</h1>
            <p className="text-sm text-[#F5F2EA]/75 leading-relaxed">{friendlyText}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-xl gold-gradient-bg px-5 py-2.5 text-sm font-bold text-[#0A0A0A] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
