import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../ErrorBoundary';

function BrokenComponent(): never {
  throw new Error('Falha simulada de renderização');
}

describe('ErrorBoundary', () => {
  it('renders fallback UI when a child throws during render', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <BrokenComponent />
      </ErrorBoundary>
    );

    expect(
      screen.getByRole('heading', { name: 'Não foi possível exibir esta tela' })
    ).toBeInTheDocument();
    expect(screen.getByText('Falha simulada de renderização')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Recarregar aplicativo' })
    ).toBeInTheDocument();

    consoleSpy.mockRestore();
  });
});
