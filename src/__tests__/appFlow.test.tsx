import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from '../App';

describe('Full shopping list user flow (E2E integration)', () => {
  it('completes Home -> Upload (demo) -> Review -> Checklist -> Lists rename & 2-tap delete', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    // 1. Tela inicial
    expect(screen.getByRole('heading', { name: 'Lista de compras' })).toBeInTheDocument();
    expect(screen.getByText('Nenhuma lista criada ainda')).toBeInTheDocument();

    // 2. Vai para envio e carrega lista de exemplo
    await user.click(screen.getByRole('button', { name: /Enviar PDF, foto ou \.txt/i }));
    await user.click(screen.getByRole('button', { name: 'Testar com lista de exemplo' }));

    // 3. Tela de revisão: 8 itens da lista demo
    expect(screen.getByRole('heading', { name: 'Revisar itens' })).toBeInTheDocument();
    const confirmBtn = screen.getByRole('button', { name: 'Confirmar lista (8 itens)' });
    await user.click(confirmBtn);

    // 4. Tela da lista criada: verifica resumo e marca 1 item
    expect(screen.getByRole('heading', { name: 'lista exemplo' })).toBeInTheDocument();
    expect(screen.getByText('0 de 8 itens')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Marcar Arroz branco 5 kg' }));
    expect(screen.getByText('1 de 8 itens')).toBeInTheDocument();
    expect(screen.getAllByText(/28,90/).length).toBeGreaterThan(0);

    // 5. Adiciona um novo item rapidamente
    const addInput = screen.getByLabelText('Novo item');
    await user.type(addInput, 'Café solúvel{enter}');
    expect(screen.getByText('1 de 9 itens')).toBeInTheDocument();

    // 6. Desmarca todos
    await user.click(screen.getByRole('button', { name: 'Desmarcar todos' }));
    expect(screen.getByText('0 de 9 itens')).toBeInTheDocument();

    // 7. Volta para Minhas listas, renomeia e apaga com confirmação em 2 toques
    await user.click(screen.getByRole('button', { name: '← Minhas listas' }));
    expect(screen.getByRole('heading', { name: 'Minhas listas' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Renomear' }));
    const renameInput = screen.getByLabelText('Nome da lista');
    await user.clear(renameInput);
    await user.type(renameInput, 'Compras de Maio{enter}');
    expect(screen.getByText('Compras de Maio')).toBeInTheDocument();

    // Confirmação em 2 toques para apagar
    await user.click(screen.getByRole('button', { name: 'Apagar' }));
    await user.click(screen.getByRole('button', { name: 'Toque de novo para apagar' }));
    expect(screen.queryByText('Compras de Maio')).not.toBeInTheDocument();
    expect(screen.getByText(/Você ainda não tem listas/i)).toBeInTheDocument();
  });
});
