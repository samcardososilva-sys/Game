import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './styles.css';

interface ErrorState {
  hasError: boolean;
  message: string;
}

class GameErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorState {
    return { hasError: true, message: error?.message || 'Erro ao inicializar renderizador 3D.' };
  }

  componentDidCatch(error: Error) {
    const bridge = (window as unknown as { AndroidBridge?: { onWebGlFallback?: (reason: string) => void } }).AndroidBridge;
    bridge?.onWebGlFallback?.(error?.message || 'WebGL init error');
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            padding: '24px',
            background: '#070d17',
            color: '#f8fafc',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: '18px', fontWeight: 800, color: '#facc15' }}>
            Falha ao iniciar WebGL 3D
          </div>
          <div style={{ fontSize: '12px', color: '#cbd5e1', maxWidth: '420px' }}>
            {this.state.message}
          </div>
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: '10px 18px',
              borderRadius: '10px',
              border: 'none',
              background: '#38bdf8',
              color: '#07111f',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Tentar novamente
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <GameErrorBoundary>
    <App />
  </GameErrorBoundary>
);
