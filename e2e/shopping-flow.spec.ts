import { expect, test } from '@playwright/test';

test.describe('Lista de Compras — E2E em navegador real', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await page.reload();
  });

  test('fluxo completo: demo -> revisão -> checklist -> edição de preço -> alerta de máximo -> renomear e apagar', async ({
    page,
  }) => {
    // 1. Tela inicial estilo Notion P&B
    await expect(page.getByRole('heading', { name: 'Lista de compras' })).toBeVisible();
    await expect(page.getByText('Nenhuma lista criada ainda')).toBeVisible();

    // 2. Navega para envio e carrega lista de exemplo
    await page.getByRole('button', { name: /Enviar PDF, foto ou \.txt/i }).click();
    await expect(page).toHaveURL(/\/enviar$/);
    await page.getByRole('button', { name: 'Testar com lista de exemplo' }).click();

    // 3. Tela de revisão: 8 itens da lista de exemplo e sobrevive a reload via sessionStorage
    await expect(page).toHaveURL(/\/revisar$/);
    await expect(page.getByRole('heading', { name: 'Revisar itens' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Revisar itens' })).toBeVisible();
    await page.getByRole('button', { name: 'Confirmar lista (8 itens)' }).click();

    // 4. Lista aberta em /listas/:id: valida recibo inicial (3 itens sem valor na demo)
    await expect(page).toHaveURL(/\/listas\/.+/);
    await expect(page.getByRole('heading', { name: 'lista exemplo' })).toBeVisible();
    await expect(page.getByText('0 de 8 itens')).toBeVisible();
    await expect(page.getByText('3 sem valor')).toBeVisible();

    // 5. Abre o item "Tomate" (sem preço), informa valor 9,50 e máximo 8,00 -> deve disparar alerta "acima do máx."
    await page.getByText('Tomate').click();
    const tomatoRow = page.locator('li.item', { hasText: 'Tomate' });
    await tomatoRow.locator('input[data-f="valor"]').fill('9,50');
    await tomatoRow.locator('input[data-f="max"]').fill('8,00');
    await tomatoRow.locator('input[data-f="max"]').blur();

    await expect(tomatoRow.getByText(/acima do máx\./i)).toBeVisible();
    await expect(page.getByText('2 sem valor')).toBeVisible();

    // 6. Marca "Arroz branco 5 kg" no carrinho e confirma atualização de progresso
    await page.getByRole('button', { name: 'Marcar Arroz branco 5 kg' }).click();
    await expect(page.getByText('1 de 8 itens')).toBeVisible();

    // 7. Volta para Minhas listas, renomeia e apaga em 2 toques
    await page.getByRole('button', { name: '← Minhas listas' }).click();
    await expect(page).toHaveURL(/\/listas$/);
    await expect(page.getByRole('heading', { name: 'Minhas listas' })).toBeVisible();

    await page.getByRole('button', { name: 'Renomear' }).click();
    const renameInput = page.getByLabel('Nome da lista');
    await renameInput.fill('Feira do mês');
    await renameInput.press('Enter');
    await expect(page.getByText('Feira do mês')).toBeVisible();

    await page.getByRole('button', { name: 'Apagar' }).click();
    await page.getByRole('button', { name: 'Toque de novo para apagar' }).click();
    await expect(page.getByText('Feira do mês')).not.toBeVisible();
  });

  test('botão Voltar do navegador e reload mantendo a lista aberta em /listas/:id', async ({
    page,
  }) => {
    await page.getByRole('button', { name: /Minhas listas/i }).click();
    await expect(page).toHaveURL(/\/listas$/);

    await page.getByRole('button', { name: '+ Criar lista' }).click();
    await page.getByLabel('Nome da nova lista').fill('Compras URL');
    await page.getByRole('button', { name: 'Criar', exact: true }).click();

    await expect(page).toHaveURL(/\/listas\/.+/);
    await expect(page.getByRole('heading', { name: 'Compras URL' })).toBeVisible();

    // Reload dentro de /listas/:id deve permanecer na mesma lista!
    await page.reload();
    await expect(page).toHaveURL(/\/listas\/.+/);
    await expect(page.getByRole('heading', { name: 'Compras URL' })).toBeVisible();

    // Botão Voltar do navegador volta para /listas e depois para /
    await page.goBack();
    await expect(page).toHaveURL(/\/listas$/);
    await expect(page.getByRole('heading', { name: 'Minhas listas' })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: 'Lista de compras' })).toBeVisible();
  });

  test('persistência após reload e funcionamento contínuo em modo offline real', async ({
    page,
    context,
  }) => {
    // Cria uma lista manualmente
    await page.getByRole('button', { name: /Minhas listas/i }).click();
    await page.getByRole('button', { name: '+ Criar lista' }).click();
    await page.getByLabel('Nome da nova lista').fill('Mercado Offline');
    await page.getByRole('button', { name: 'Criar', exact: true }).click();

    await expect(page.getByRole('heading', { name: 'Mercado Offline' })).toBeVisible();

    // Simula queda total de internet dentro do supermercado
    await context.setOffline(true);
    await expect(page.locator('.auth-bar').getByText(/Offline/i)).toBeVisible();

    // Adiciona e marca item sem internet
    await page.getByLabel('Novo item').fill('Café em pó');
    await page.getByRole('button', { name: 'Adicionar' }).click();
    await page.getByRole('button', { name: 'Marcar Café em pó' }).click();
    await expect(page.getByText('1 de 1 itens')).toBeVisible();

    // Volta online e recarrega a página na própria URL da lista para confirmar persistência
    await context.setOffline(false);
    await page.reload();

    await expect(page).toHaveURL(/\/listas\/.+/);
    await expect(page.getByRole('heading', { name: 'Mercado Offline' })).toBeVisible();
    await expect(page.getByText('1 de 1 itens')).toBeVisible();
  });

  test('layout responsivo sem overflow horizontal em todas as telas', async ({ page }) => {
    const checkNoHorizontalOverflow = async () => {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow).toBeLessThanOrEqual(1);
    };

    await checkNoHorizontalOverflow();

    await page.getByRole('button', { name: /Enviar PDF, foto ou \.txt/i }).click();
    await checkNoHorizontalOverflow();

    await page.getByRole('button', { name: 'Testar com lista de exemplo' }).click();
    await checkNoHorizontalOverflow();

    await page.getByRole('button', { name: 'Confirmar lista (8 itens)' }).click();
    await checkNoHorizontalOverflow();

    await page.getByRole('button', { name: '← Minhas listas' }).click();
    await checkNoHorizontalOverflow();
  });
});
