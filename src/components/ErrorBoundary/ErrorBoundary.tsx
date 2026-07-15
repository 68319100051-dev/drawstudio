import { Component, type ReactNode, type ErrorInfo } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          height: '100vh', fontFamily: 'Inter, sans-serif', color: '#0f172a', background: '#f8fafc', gap: 16, padding: 32,
        }}>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>เกิดข้อผิดพลาด</h1>
          <p style={{ margin: 0, color: '#64748b', textAlign: 'center', maxWidth: 400 }}>
            {this.state.error?.message || 'Something went wrong'}
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: '8px 24px', background: '#6366f1', color: '#fff', border: 'none',
              borderRadius: 8, cursor: 'pointer', fontSize: 14, fontWeight: 500,
            }}
          >
            รีโหลดหน้า
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
