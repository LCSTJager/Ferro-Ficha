# Ferro & Ficha — versão hospedada

Front-end em **Next.js**, banco de dados **Supabase** (Postgres + Auth), deploy gratuito na **Vercel**. Sem custo fixo: Vercel Hobby e Supabase Free Tier são planos gratuitos permanentes (não são trial), suficientes pra um app de uso pessoal.

## 1. Criar o projeto no Supabase

1. Crie uma conta em [supabase.com](https://supabase.com) e clique em **New project** (plano Free).
2. Anote a **senha do banco** que você definir (só é necessária se for acessar o Postgres diretamente; não é usada pelo app).
3. Espere o projeto terminar de provisionar (leva ~2 minutos).
4. Vá em **SQL Editor > New query**, cole todo o conteúdo do arquivo `sql/schema.sql` deste projeto e clique em **Run**. Isso cria as tabelas `gyms`, `workouts` e `sessions`, já com Row Level Security habilitado (cada login só enxerga os próprios dados).
5. Vá em **Project Settings > API** e anote dois valores:
   - **Project URL** → vai virar `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public key** → vai virar `NEXT_PUBLIC_SUPABASE_ANON_KEY`
6. (Opcional, recomendado pra uso pessoal) Em **Authentication > Providers > Email**, você pode desativar a exigência de confirmação por e-mail ("Confirm email") pra conseguir logar imediatamente após criar sua conta, sem depender de configurar envio de e-mail. Se deixar ativado, o Supabase envia um e-mail de confirmação usando o serviço de e-mail padrão dele (limitado, mas funciona para poucos usuários).

## 2. Rodar localmente (opcional, pra testar antes de publicar)

```bash
npm install
cp .env.local.example .env.local
# edite .env.local com a URL e a anon key do seu projeto Supabase
npm run dev
```

Acesse `http://localhost:3000`, crie sua conta na tela de login e comece a usar.

## 3. Publicar na Vercel (gratuito)

1. Suba este projeto para um repositório no GitHub (ou GitLab/Bitbucket).
2. Em [vercel.com](https://vercel.com), clique em **Add New > Project** e importe esse repositório.
3. Em **Environment Variables**, adicione:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   (os mesmos valores do passo 1)
4. Clique em **Deploy**. Em cerca de um minuto seu app estará no ar em um domínio `.vercel.app` gratuito.
5. Volte ao Supabase, em **Authentication > URL Configuration**, e adicione a URL da Vercel (ex: `https://ferro-e-ficha.vercel.app`) em **Site URL** e **Redirect URLs**, para o fluxo de autenticação funcionar corretamente em produção.

Pronto — o app está no ar, gratuito, com login próprio e dados isolados por usuário.

## Arquitetura

- **Frontend**: Next.js (App Router), sem CSS framework — estilos em `app/globals.css`, mantendo a identidade visual (tema escuro/claro, dourado, tipografia de academia) da versão original em arquivo único.
- **Autenticação**: Supabase Auth (e-mail + senha). `middleware.js` protege todas as rotas exceto `/login`.
- **Banco de dados**: Postgres via Supabase. Tabelas `gyms`, `workouts` e `sessions` — ver `sql/schema.sql`. Listas aninhadas que são sempre lidas/escritas em bloco (exercícios de uma ficha, séries de uma sessão) ficam em colunas `jsonb`, evitando tabelas de junção desnecessárias.
- **Segurança**: Row Level Security no Postgres — cada política SQL garante `auth.uid() = user_id`, então mesmo que alguém descubra a URL do projeto, só acessa os próprios dados autenticado.
- **Sessão em andamento**: continua guardada no `localStorage` do navegador (como na versão original) e só vira uma linha na tabela `sessions` quando o treino é finalizado — assim um recarregamento de página no meio do treino não perde nada.

## O que ficou de fora nesta primeira versão hospedada

Pra focar no essencial da migração (autenticação + banco compartilhado), a exportação em **XML e XLSX** e a importação de backup **JSON** da versão original não foram portadas ainda. Se quiser, é só pedir que eu adiciono — inclusive dá pra fazer uma rota de exportação que gera o arquivo a partir dos dados do Supabase.
