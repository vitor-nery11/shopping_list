import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from '../App';

async function registerUser(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  email: string,
  password: string
) {
  await user.click(screen.getAllByRole('link', { name: 'Criar conta' })[0]);
  await user.type(screen.getByLabelText('Nome'), name);
  await user.type(screen.getByLabelText('E-mail'), email);
  await user.type(screen.getByLabelText('Senha'), password);
  await user.type(screen.getByLabelText('Confirmar senha'), password);
  await user.click(screen.getByRole('button', { name: 'Criar conta' }));
}

describe('Full shopping list user flow (E2E integration)', () => {
  it('completes SignUp -> Home -> Upload (demo) -> Review -> Checklist -> Lists rename & 2-tap delete', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    // 0. Usuário não autenticado é direcionado para login e cria conta
    expect(screen.getByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    await registerUser(user, 'Lara Cristina', 'lara@exemplo.com', '123456');

    // 1. Tela inicial personalizada para a usuária
    expect(
      await screen.findByRole('heading', { name: 'Lista de compras' })
    ).toBeInTheDocument();
    expect(screen.getByText('Ambiente de Lara')).toBeInTheDocument();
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

  it('isolates shopping lists between different users on logout/login', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    // Usuária A cria uma lista
    await registerUser(user, 'Ana Silva', 'ana@exemplo.com', 'segredo1');
    await user.click(await screen.findByRole('button', { name: /Minhas listas/i }));
    await user.click(screen.getByRole('button', { name: '+ Criar lista' }));
    await user.type(screen.getByLabelText('Nome da nova lista'), 'Lista da Ana{enter}');
    expect(screen.getByRole('heading', { name: 'Lista da Ana' })).toBeInTheDocument();

    // Sai da conta da Ana
    await user.click(screen.getByRole('button', { name: 'Sair' }));
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();

    // Usuário B cria outra conta e deve ver ambiente vazio
    await registerUser(user, 'Bruno Costa', 'bruno@exemplo.com', 'segredo2');
    expect(await screen.findByText('Ambiente de Bruno')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma lista criada ainda')).toBeInTheDocument();

    // Sai e entra novamente como Ana -> sua lista continua lá
    await user.click(screen.getByRole('button', { name: 'Sair' }));
    await screen.findByRole('heading', { name: 'Entrar' });
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await user.type(screen.getByLabelText('Senha'), 'segredo1');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Ambiente de Ana')).toBeInTheDocument();
    expect(screen.getByText('1 lista em 1 mês')).toBeInTheDocument();
  });
});
