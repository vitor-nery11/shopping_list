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
    await user.click(screen.getByRole('button', { name: 'Voltar para Minhas listas' }));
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
    expect(screen.queryByRole('button', { name: 'Sair' })).not.toBeInTheDocument();

    // Volta para Minhas listas e sai da conta da Ana
    await user.click(screen.getByRole('button', { name: 'Voltar para Minhas listas' }));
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

  it('shares a list via invite link and syncs items between owner and invited editor', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    // 1. Lara cria uma lista e gera o link de convite
    await registerUser(user, 'Lara Cristina', 'lara-share@exemplo.com', '123456');
    await user.click(await screen.findByRole('button', { name: /Minhas listas/i }));
    await user.click(screen.getByRole('button', { name: '+ Criar lista' }));
    await user.type(
      screen.getByLabelText('Nome da nova lista'),
      'Mercado da Casa{enter}'
    );
    expect(
      await screen.findByRole('heading', { name: 'Mercado da Casa' })
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Compartilhar' }));
    const inviteInput = (await screen.findByLabelText(
      'Link de convite da lista'
    )) as HTMLInputElement;
    expect(inviteInput.value).toContain('/convite/');
    const invitePath = new URL(inviteInput.value).pathname;

    // 2. Lara volta para Minhas listas e sai da conta
    await user.click(screen.getByRole('button', { name: 'Voltar para Minhas listas' }));
    await user.click(screen.getByRole('button', { name: 'Sair' }));
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    unmount();

    // 3. Vitor abre o link de convite deslogado -> faz cadastro -> cai no convite -> entra na lista
    render(
      <MemoryRouter initialEntries={[invitePath]}>
        <App />
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/aceitar o convite da lista compartilhada/i)
    ).toBeInTheDocument();
    await registerUser(user, 'Vitor Nery', 'vitor-share@exemplo.com', '123456');

    expect(
      await screen.findByRole('heading', { name: 'Mercado da Casa' })
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Entrar na lista compartilhada' })
    );

    // 4. Vitor adiciona um item na lista compartilhada e verifica que o e-mail da dona não é exposto
    const sharedButton = await screen.findByRole('button', { name: 'Compartilhada (2)' });
    expect(sharedButton).toBeInTheDocument();
    await user.click(sharedButton);
    expect(screen.getByText('Lara Cristina')).toBeInTheDocument();
    expect(screen.queryByText('lara-share@exemplo.com')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fechar' }));

    await user.type(screen.getByLabelText('Novo item'), 'Café especial{enter}');
    expect(screen.getByText('Café especial')).toBeInTheDocument();

    // 5. Vitor volta para Minhas listas, sai e Lara entra de volta -> vê o item adicionado por Vitor
    await user.click(screen.getByRole('button', { name: 'Voltar para Minhas listas' }));
    await user.click(screen.getByRole('button', { name: 'Sair' }));
    await screen.findByRole('heading', { name: 'Entrar' });
    await user.type(screen.getByLabelText('E-mail'), 'lara-share@exemplo.com');
    await user.type(screen.getByLabelText('Senha'), '123456');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    await user.click(await screen.findByRole('button', { name: /Minhas listas/i }));
    await user.click(screen.getByText('Mercado da Casa'));
    expect(await screen.findByText('Café especial')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Compartilhada (2)' })).toBeInTheDocument();
  });

  it('recovers and resets password via "Esqueci minha senha" flow', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    // 1. Cria conta e sai
    await registerUser(user, 'Carlos Melo', 'carlos@exemplo.com', 'senha123');
    expect(await screen.findByText('Ambiente de Carlos')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sair' }));
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();

    // 2. Acessa "Esqueci minha senha" e solicita recuperação
    await user.click(screen.getByRole('link', { name: 'Esqueci minha senha' }));
    expect(
      screen.getByRole('heading', { name: 'Esqueci minha senha' })
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText('E-mail'), 'carlos@exemplo.com');
    await user.click(screen.getByRole('button', { name: 'Enviar link de recuperação' }));
    expect(
      await screen.findByText(/Se existir uma conta com este e-mail/i)
    ).toBeInTheDocument();

    // 3. Abre a tela de redefinição e salva a nova senha
    await user.click(screen.getByRole('button', { name: 'Definir nova senha agora' }));
    expect(screen.getByRole('heading', { name: 'Redefinir senha' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Nova senha'), 'novasenha99');
    await user.type(screen.getByLabelText('Confirmar nova senha'), 'novasenha99');
    await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(await screen.findByText('Senha atualizada com sucesso!')).toBeInTheDocument();

    // 4. Volta ao login: senha antiga falha e nova senha autentica
    await user.click(screen.getByRole('button', { name: 'Voltar para o login' }));
    await user.type(screen.getByLabelText('E-mail'), 'carlos@exemplo.com');
    await user.type(screen.getByLabelText('Senha'), 'senha123');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('E-mail ou senha incorretos.')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Senha'));
    await user.type(screen.getByLabelText('Senha'), 'novasenha99');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Ambiente de Carlos')).toBeInTheDocument();
  });

  it('shows friendly message for invalid or expired password reset link', async () => {
    render(
      <MemoryRouter initialEntries={['/redefinir-senha?token=expirado']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Redefinir senha' })).toBeInTheDocument();
    expect(
      screen.getByText(/Link de recuperação inválido ou expirado/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Solicitar novo link' })
    ).toBeInTheDocument();
  });
});
