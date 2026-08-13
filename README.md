# Ferro & Ficha

Front-end em **Next.js**, banco de dados **Supabase** (Postgres + Auth), deploy gratuito na **Vercel**. Sem custo fixo: Vercel Hobby e Supabase Free Tier

## O que é o Ferro & Ficha

É um projeto para pessoas que treinam em uma ou múltiplas academias e desejam monitorar os treinos. O App tem recursos de login e sincronização entre dispositivos através do banco de dados, criar fichas de treino (treinos montados), iniciar treinos, adicionar ou retirar séries enquanto executando o treino, mudar o peso e entre outras funcionalidades relacionadas. Uma solução gratuíta feita para aqueles que não querem pagar por assinaturas em aplicativos de treinos padrão.

## Arquitetura

- **Frontend**: Next.js (App Router), sem CSS framework — estilos em `app/globals.css`, mantendo a identidade visual (tema escuro/claro, dourado, tipografia de academia) da versão original em arquivo único.
- **Autenticação**: Supabase Auth (e-mail + senha). `middleware.js` protege todas as rotas exceto `/login`.
- **Banco de dados**: Postgres via Supabase. Tabelas `gyms`, `workouts` e `sessions` — ver `sql/schema.sql`. Listas aninhadas que são sempre lidas/escritas em bloco (exercícios de uma ficha, séries de uma sessão) ficam em colunas `jsonb`, evitando tabelas de junção desnecessárias.
- **Segurança**: Row Level Security no Postgres — cada política SQL garante `auth.uid() = user_id`, então mesmo que alguém descubra a URL do projeto, só acessa os próprios dados autenticado.
- **Sessão em andamento**: continua guardada no `localStorage` do navegador (como na versão original) e só vira uma linha na tabela `sessions` quando o treino é finalizado — assim um recarregamento de página no meio do treino não perde nada.
