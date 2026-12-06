import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Erro inesperado de renderização.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary capturou uma falha:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main>
        <section className="error-fallback" role="alert">
          <span className="home-eyebrow">Algo deu errado</span>
          <h1>Não foi possível exibir esta tela</h1>
          <p className="src">
            Suas listas salvas não foram perdidas. Tente recarregar o aplicativo para
            continuar.
          </p>

          <div className="error-actions">
            <button type="button" className="btn" onClick={this.handleReload}>
              Recarregar aplicativo
            </button>
            <button type="button" className="btn line" onClick={this.handleReset}>
              Tentar novamente
            </button>
          </div>

          {this.state.errorMessage && (
            <details className="error-details">
              <summary>Detalhes técnicos</summary>
              <code>{this.state.errorMessage}</code>
            </details>
          )}
        </section>
      </main>
    );
  }
}
