# Lista de Compras (IA + Supabase Realtime + PWA)

Aplicativo web instalável (PWA) para gestão de compras mensais com extração automática de itens via **Google Gemini**, sincronização na nuvem com **Supabase**, compartilhamento de listas em **tempo real** por link de convite e funcionamento **offline-first** para uso dentro do supermercado.

---

## Funcionalidades

- **Leitura por IA (PDF, foto ou `.txt`):** extrai nome, marca, quantidade, unidade, categoria, valor unitário e preço máximo aceito, com fallback automático entre modelos Gemini em caso de sobrecarga (`503`).
- **Organização mensal e controle financeiro:** listas agrupadas por mês, resumo em tempo real de *Total estimado*, *Já no carrinho*, *Falta comprar* e alerta automático quando o preço passa do valor máximo definido.
- **Contas e ambiente isolado por usuário:** telas dedicadas de Login (`/login`) e Cadastro (`/cadastro`), perfis sincronizados em `public.profiles` e isolamento total via **Row Level Security (RLS)** no PostgreSQL.
- **Compartilhamento em tempo real por link:** gere um link `/convite/:token`, revogue/rotacione o link quando quiser, gerencie participantes e acompanhe edições e presença ao vivo via **Supabase Realtime**.
- **Offline-first & PWA:** instalável no Android e iOS em tela cheia (`standalone`), com fila de sincronização offline (`offlineQueue`) que reenvia alterações automaticamente quando a conexão volta.

---

## Stack

- **Front-end:** React 19, TypeScript, Vite 6, React Router 7, Zod
- **Backend / Banco / Auth / Realtime:** Supabase (PostgreSQL + RLS + GoTrue Auth + Realtime)
- **IA:** Google GenAI SDK (`@google/genai`)
- **PWA:** `vite-plugin-pwa` (Workbox)
- **Qualidade & Testes:** ESLint, Prettier, Vitest, Testing Library, Playwright, GitHub Actions

---

## Como rodar localmente

### 1. Pré-requisitos
- Node.js 22+
- npm 10+

### 2. Instalação
```bash
npm install
```

### 3. Variáveis de ambiente
Copie o arquivo `.env.example` para `.env` na raiz do projeto e preencha suas credenciais:

```env
VITE_GEMINI_API_KEY=sua_chave_do_google_ai_studio
VITE_GEMINI_MODEL=gemini-4-hydrogen

VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

> **Dica:** O arquivo `.env` é ignorado pelo Git. Para testes locais sem Supabase, a aplicação funciona em modo local isolado no navegador (inclusive simulando convites entre contas).

### 4. Configurar o banco de dados no Supabase
1. Acesse o **SQL Editor** do seu projeto no Supabase.
2. Execute todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql).
   - Cria as tabelas `profiles`, `shopping_lists`, `shopping_items`, `list_members` e `list_invites`.
   - Configura triggers automáticos, funções `SECURITY DEFINER` para convites, políticas **RLS** e a publicação **Supabase Realtime**.
3. Em **Authentication → URL Configuration**, adicione sua URL local (`http://localhost:5173`) e, depois do deploy, a URL de produção em **Site URL** e **Redirect URLs**.

### 5. Iniciar em desenvolvimento
```bash
npm run dev
```

---

## Scripts disponíveis

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor de desenvolvimento Vite (`http://localhost:5173`) |
| `npm run build` | Compila TypeScript e gera o bundle de produção + Service Worker PWA em `dist/` |
| `npm run preview` | Pré-visualiza o build de produção localmente |
| `npm run lint` | Executa o ESLint |
| `npm run format` | Formata `src/**/*.{ts,tsx,css}` com Prettier |
| `npm run format:check` | Verifica formatação sem alterar arquivos (usado no CI) |
| `npm run typecheck` | Valida tipos com `tsc --noEmit` |
| `npm run test` | Executa testes unitários e de integração no Vitest |
| `npm run test:e2e` | Executa testes ponta a ponta no Playwright |
| `npm run check` | Roda `lint`, `typecheck`, `test` e `build` em sequência |

---

## Deploy na Vercel e Instalação como App (PWA)

O projeto já inclui [`vercel.json`](vercel.json) com rewrite SPA para todas as rotas (`/login`, `/listas/:id`, `/convite/:token`) e headers de segurança/PWA.

Passos para publicar:
1. Importe o repositório na **Vercel**.
2. Cadastre as variáveis do `.env` em **Environment Variables**.
3. Faça o deploy e adicione a URL `https://...` nas URLs permitidas do **Supabase Auth** (*Authentication → URL Configuration*).
4. No celular, abra o link publicado e toque em **Instalar aplicativo** (Chrome/Android) ou **Compartilhar → Adicionar à Tela de Início** (Safari/iOS).
