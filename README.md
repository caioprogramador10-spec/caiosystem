# CaioSystem — Tecnologia & Soluções

> *Transformando desafios em soluções inteligentes.*

Plataforma digital da CaioSystem: site institucional, sistema de solicitação de orçamentos com protocolo, área do cliente e painel administrativo.

**Stack:** HTML5, CSS3 e JavaScript puro (ES modules, sem frameworks) + Supabase (PostgreSQL, Auth, Storage, Realtime e Edge Functions).

---

## Sumário

1. [Estrutura do projeto](#1-estrutura-do-projeto)
2. [Rodar localmente](#2-rodar-localmente)
3. [Configurar o Supabase](#3-configurar-o-supabase)
4. [Configurar o site (`js/config.js`)](#4-configurar-o-site-jsconfigjs)
5. [Criar o primeiro administrador](#5-criar-o-primeiro-administrador)
6. [E-mails transacionais e Edge Functions](#6-e-mails-transacionais-e-edge-functions)
7. [Publicar o site](#7-publicar-o-site)
8. [Segurança](#8-segurança)
9. [Testes](#9-testes)
10. [Variáveis, segredos e integrações](#10-variáveis-segredos-e-integrações)
11. [Conteúdo a revisar antes de publicar](#11-conteúdo-a-revisar-antes-de-publicar)

---

## 1. Estrutura do projeto

```
caiosystem/
├── index.html                 Página inicial
├── 404.html                   Página não encontrada
├── pages/                     Demais páginas
│   ├── servicos.html  sobre.html  portfolio.html  contato.html  privacidade.html
│   ├── orcamento.html         Solicitação de orçamento (4 etapas, anexos, protocolo)
│   ├── acompanhar.html        Acompanhamento público por protocolo + e-mail
│   ├── login.html  cadastro.html  recuperar-senha.html  nova-senha.html
│   ├── cliente.html           Área do cliente (SPA por hash)
│   └── admin.html             Painel administrativo (SPA por hash)
├── css/                       global, components, home, pages, dashboard, responsive
├── js/
│   ├── config.js              ÚNICO arquivo de configuração do frontend
│   ├── core/                  Supabase, auth, DOM seguro (escape XSS), UI, validação, formatação…
│   ├── data/services.js       Catálogo inicial de serviços (fonte do seed.sql)
│   ├── pages/                 Scripts das páginas públicas
│   ├── portal/cliente.js      Área do cliente
│   └── admin/                 Módulos do painel (leads, clientes, propostas, projetos…)
├── assets/                    Mascote, ícones, imagem de compartilhamento
├── database/
│   ├── schema.sql             Esquema completo: tabelas, índices, triggers, funções, RLS, Storage
│   ├── seed.sql               Serviços iniciais (gerado por `npm run seed`)
│   └── reset-caiosystem.sql   Limpa uma instalação incompleta para reinstalar
├── supabase/functions/        Edge Functions (Deno): notify-email, admin-users
├── tests/                     Testes de banco (PGlite), frontend e mock de interface
├── tools/                     Servidor local, build, seed e sitemap
├── .github/workflows/pages.yml  Publicação automática no GitHub Pages
├── _headers  vercel.json      Cabeçalhos de segurança para Netlify/Cloudflare/Vercel
└── robots.txt
```

## 2. Rodar localmente

Requisito: **Node.js 18+** (apenas para o servidor local e os testes; o site em si não precisa de build).

```powershell
npm install
```

```powershell
npm run dev
```

Acesse `http://localhost:5173`. Sem o Supabase configurado, as páginas públicas funcionam, uma faixa avisa que o backend não está conectado e a área do cliente/painel mostram "Plataforma em configuração".

**Modo de teste de interface (sem Supabase):** `MOCK=1` troca a biblioteca do Supabase por um mock em memória (`tests/mock/supabase-mock.js`) para navegar pelo portal e pelo painel com dados de exemplo. Use `?mock_role=admin`, `staff`, `client` ou `none` na URL. Esse modo existe apenas no servidor de desenvolvimento e **não** faz parte do site publicado.

```powershell
$env:MOCK='1'; $env:PORT='5174'; node tools/serve.mjs
```

## 3. Configurar o Supabase

1. Crie um projeto em [supabase.com](https://supabase.com) (região recomendada: São Paulo).
2. **SQL Editor** → cole e execute todo o conteúdo de `database/schema.sql`. Ele cria:
   - tabelas `profiles, clients, services, leads, lead_status_history, lead_interactions, proposals, proposal_items, proposal_events, projects, project_stages, project_tasks, project_updates, messages, notifications, portfolio, portfolio_images, testimonials, attachments, activity_logs, rate_limits`;
   - chaves estrangeiras, índices, `check constraints`, triggers (protocolo, numeração de propostas, totais, histórico, notificações, logs);
   - funções RPC seguras (`submit_lead`, `track_lead`, `respond_proposal`, `admin_dashboard_stats`…);
   - **RLS em todas as tabelas** e políticas de Storage;
   - buckets `public-assets` (público, imagens do site), `lead-attachments` e `project-files` (privados);
   - publicação Realtime para `messages` e `notifications`.
   > **Erro "already exists"** (ex.: `type "user_role" already exists`): uma execução anterior ficou pela metade. Rode `database/reset-caiosystem.sql` (remove só objetos da CaioSystem) e depois o `schema.sql` inteiro de novo.
3. Execute `database/seed.sql` para cadastrar os serviços iniciais (pode ser editado depois pelo painel).
4. **Authentication → Providers → Email:** mantenha *Confirm email* **ativado**.
5. **Authentication → URL Configuration:**
   - *Site URL:* a URL pública do site (ex.: `https://www.seudominio.com.br`);
   - *Redirect URLs:* adicione `https://www.seudominio.com.br/pages/*` (cobre `login.html` e `nova-senha.html`) e, para testes locais, `http://localhost:5173/pages/*`.
6. (Recomendado) **Authentication → Emails → SMTP Settings:** configure um SMTP próprio (por exemplo o do Resend). O SMTP padrão do Supabase tem limite baixo de envios e serve apenas para testes.
7. (Recomendado) **Authentication → Email Templates:** traduza os textos de confirmação, convite e recuperação de senha para português.
8. **Project Settings → API:** copie a *Project URL* e a chave **anon / publishable** para o `js/config.js`.

> O esquema foi escrito para ser executado em um projeto novo. Para atualizar um banco já em produção, aplique as mudanças como migrações.

## 4. Configurar o site (`js/config.js`)

| Campo | Descrição |
|---|---|
| `supabaseUrl` | URL do projeto Supabase |
| `supabaseAnonKey` | Chave pública **anon** (nunca a `service_role`) |
| `siteUrl` | URL pública do site, sem barra final |
| `company.email`, `whatsapp`, `phoneDisplay`, `address`, `mapsUrl`, `businessHours`, `document` | Dados de contato. **Campos vazios não aparecem no site.** Preencha só com dados reais. |
| `company.socials` | URLs das redes sociais (vazias ficam ocultas) |
| `gaMeasurementId` | Google Analytics 4 (`G-XXXXXXX`), opcional |
| `uploads` | Limites de anexos (não podem ser maiores que os dos buckets) |

Também vale revisar: `assets/images/og-caiosystem.jpg` (imagem de compartilhamento) e os metadados `og:url` / JSON-LD em `index.html` depois de definir o domínio.

### Modo claro e escuro

O site abre no **modo escuro** (padrão da marca). O botão de sol/lua no cabeçalho, no menu do celular e na barra dos painéis alterna para o **modo claro**; a escolha fica salva no navegador do visitante (`localStorage`, chave `caiosystem-theme`).

- `js/theme-init.js` aplica o tema antes de a página aparecer (evita piscar). Toda página HTML precisa carregá-lo no `<head>`.
- `css/premium.css` é a camada de acabamento visual (vidro, brilhos, bordas em degradê, animações discretas). Fica entre `responsive.css` e `theme-light.css`; removê-lo volta ao visual básico sem quebrar nada. O efeito de luz nos cartões vem de `js/core/effects.js`.
- `css/theme-light.css` contém só as cores do modo claro e deve ser o **último** CSS da página.
- Para abrir no tema do sistema do visitante em vez de sempre escuro, troque em `js/theme-init.js` a linha `var theme = 'dark';` por `var theme = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';`.

## 5. Criar o primeiro administrador

Por segurança, **ninguém consegue se promover a administrador pelo site**: todo cadastro nasce como `client` e o banco bloqueia alterações de função feitas pelo próprio usuário.

1. Crie sua conta pelo site em **Criar conta** e confirme o e-mail.
2. No **SQL Editor** do Supabase (que roda com privilégios de sistema), execute:

```sql
update public.profiles set role = 'admin' where email = 'seu-email@dominio.com';
```

3. Saia e entre novamente: você será levado ao painel (`pages/admin.html`).

Depois disso, outros membros podem ser promovidos a **Equipe** (`staff`) ou **Administrador** pelo painel, em *Usuários e permissões*.

| Função | Acesso |
|---|---|
| `client` | Somente a própria área do cliente e os próprios dados |
| `staff` | Painel: leads, clientes, propostas, projetos, mensagens, conteúdo do site, logs |
| `admin` | Tudo de `staff` + usuários/permissões, bloqueios e exclusões |

## 6. E-mails transacionais e Edge Functions

As notificações dentro da plataforma (sino e Realtime) funcionam só com o banco. **E-mails** dependem de um provedor externo; o projeto usa o [Resend](https://resend.com). Sem as credenciais, nenhum e-mail é enviado, e nada é simulado.

### 6.1 Publicar as funções

Instale a [Supabase CLI](https://supabase.com/docs/guides/cli) e, na pasta do projeto:

```powershell
supabase login
```

```powershell
supabase link --project-ref SEU_PROJECT_REF
```

```powershell
supabase functions deploy admin-users
```

```powershell
supabase functions deploy notify-email --no-verify-jwt
```

`notify-email` é chamada pelos webhooks do banco e se autentica pelo cabeçalho secreto `x-webhook-secret` (por isso `--no-verify-jwt`). `admin-users` exige o login de um administrador, verificado dentro da função.

### 6.2 Segredos (Edge Functions → Secrets)

```powershell
supabase secrets set RESEND_API_KEY=re_xxx EMAIL_FROM="CaioSystem <contato@seudominio.com.br>" ADMIN_EMAIL=comercial@seudominio.com.br SITE_URL=https://www.seudominio.com.br WEBHOOK_SECRET=uma-frase-longa-e-aleatoria ALLOWED_ORIGIN=https://www.seudominio.com.br
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` já são fornecidas automaticamente às funções. A chave `service_role` fica **somente** no servidor.

No Resend, verifique o domínio usado em `EMAIL_FROM` (registros DNS SPF/DKIM).

### 6.3 Webhooks do banco

Em **Database → Webhooks**, crie um webhook para cada evento abaixo, do tipo *HTTP Request*, método `POST`, URL `https://SEU_PROJECT_REF.supabase.co/functions/v1/notify-email` e cabeçalho `x-webhook-secret: <WEBHOOK_SECRET>`:

| Tabela | Evento | E-mail enviado |
|---|---|---|
| `leads` | Insert | Aviso à equipe + confirmação com protocolo para o solicitante |
| `proposals` | Update | Proposta enviada (cliente) / aprovada, recusada ou com ajustes (equipe) |
| `project_updates` | Insert | Nova atualização de projeto (cliente; atualizações internas são ignoradas) |
| `messages` | Insert | Nova mensagem (cliente ou equipe) |

### 6.4 O que `admin-users` faz

- **Convidar cliente** (painel → Clientes → cliente → *Convidar para o portal*): envia o convite do Supabase Auth; o cliente define a senha em `nova-senha.html` e é vinculado ao cadastro pelo e-mail.
- **Bloquear/desbloquear** (painel → Usuários): além do bloqueio no perfil (que já corta o acesso aos dados pelas regras do banco), bane o usuário no Auth e impede a renovação da sessão.

Sem a função publicada, o painel avisa claramente e o bloqueio no perfil continua valendo.

## 7. Publicar o site (GitHub Pages)

O site é estático e já vem com um workflow pronto em `.github/workflows/pages.yml`. A cada `push` na branch `main` ele roda os testes, gera a pasta `dist/` (só os arquivos públicos; banco, testes, ferramentas e Edge Functions ficam de fora) e publica no GitHub Pages.

### 7.1 Primeira publicação

1. Crie um repositório no GitHub (ex.: `caiosystem`). Ele pode ser público; o `config.js` só contém a chave pública `anon`, nunca segredos.
2. Na pasta do projeto, envie o código:

```powershell
git init -b main
```

```powershell
git add .
```

```powershell
git commit -m "CaioSystem: primeira versão"
```

```powershell
git remote add origin https://github.com/SEU_USUARIO/caiosystem.git
```

```powershell
git push -u origin main
```

3. No GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Acompanhe em **Actions**. Ao terminar, o site fica em `https://SEU_USUARIO.github.io/caiosystem/` (ou na raiz, se o repositório se chamar `SEU_USUARIO.github.io`).

O workflow detecta sozinho o caminho base (`/caiosystem/`) para a página 404. Todas as outras páginas usam caminhos relativos e funcionam em qualquer pasta.

### 7.2 Depois de publicar

1. **Supabase → Authentication → URL Configuration:**
   - *Site URL:* `https://SEU_USUARIO.github.io/caiosystem/`
   - *Redirect URLs:* `https://SEU_USUARIO.github.io/caiosystem/pages/*`
2. `js/config.js` → `siteUrl: 'https://SEU_USUARIO.github.io/caiosystem'` (sem barra no final).
3. Segredos das Edge Functions: `SITE_URL=https://SEU_USUARIO.github.io/caiosystem` e `ALLOWED_ORIGIN=https://SEU_USUARIO.github.io` (a origem não inclui a pasta).
4. Sitemap: gere e faça commit do `sitemap.xml`, depois descomente a linha `Sitemap:` do `robots.txt` com a URL completa:

```powershell
npm run sitemap -- https://SEU_USUARIO.github.io/caiosystem
```

**Domínio próprio (opcional):** em *Settings → Pages → Custom domain*, informe o domínio e crie o registro DNS indicado pelo GitHub. Marque *Enforce HTTPS*. Em seguida troque as URLs acima pelo domínio.

### 7.3 Segurança no GitHub Pages

O GitHub Pages não permite configurar cabeçalhos HTTP. Por isso o build insere a política de segurança (CSP) como `<meta http-equiv="Content-Security-Policy">` em todas as páginas. A política libera apenas o próprio site, `*.supabase.co`, jsDelivr (biblioteca do Supabase), Google Fonts e Google Analytics. O HTTPS é fornecido pelo próprio GitHub.

Duas proteções só existem por cabeçalho e não se aplicam no Pages: `frame-ancestors`/`X-Frame-Options` (impedir que o site seja exibido dentro de outro) e HSTS. Os dados continuam protegidos pelo banco (RLS). Se quiser essas proteções extras, publique a mesma pasta `dist/` na Cloudflare Pages ou no Netlify (usam o arquivo `_headers`) ou na Vercel (usa o `vercel.json`).

Para testar o build localmente:

```powershell
npm run build
```

## 8. Segurança

- **RLS em todas as tabelas.** Clientes só leem os próprios dados (propostas, projetos, arquivos, mensagens); tarefas e atualizações internas e anexos marcados como internos não aparecem para eles.
- **Permissões validadas no banco**, não no JavaScript: funções `is_admin()` / `is_staff()` / `current_client_id()` em todas as políticas; operações sensíveis via funções `SECURITY DEFINER` com `search_path` fixo.
- **Sem autopromoção:** o trigger `protect_profile` impede que alguém altere a própria função ou bloqueio; apenas administradores alteram outros perfis. Usuários bloqueados perdem acesso a todos os dados.
- **Formulários públicos** só gravam pela função `submit_lead`, que valida e limita cada campo, verifica o honeypot anti-spam e aplica **limite de envios** por IP (hash SHA-256) e por e-mail. O acompanhamento por protocolo também tem limite de tentativas.
- **Arquivos privados** em buckets privados, acessados por URLs assinadas temporárias; tipos e tamanhos limitados no bucket e no navegador; nomes de arquivo normalizados; anexos públicos de orçamento só com o token da própria solicitação (válido por 2 horas, até 5 arquivos).
- **XSS:** todo HTML é gerado pelo template `` html`…` ``, que escapa os valores automaticamente; URLs externas passam por `safeUrl`; CSP restritiva na hospedagem.
- **Logs de atividade** gerados por triggers (não editáveis pelo navegador).
- **Credenciais:** o frontend usa apenas a chave pública `anon`. A `service_role` existe somente nas Edge Functions. Os testes verificam que nenhum segredo aparece no código do navegador.
- Redirecionamentos após o login só aceitam caminhos internos (sem *open redirect*).

## 9. Testes

```powershell
npm test
```

- `tests/database.test.mjs` executa o `schema.sql` real em PostgreSQL (WASM, via PGlite) com uma simulação dos papéis do Supabase (`anon`, `authenticated`, `service_role`) e verifica RLS, permissões, autopromoção, bloqueios, protocolo, limites anti-spam, propostas, anexos, notificações e logs (38 testes).
- `tests/frontend.test.mjs` verifica a sintaxe de todo o JS, se todos os imports e ícones existem, os links e recursos das páginas, o escape de HTML, validações, formatação e a ausência de segredos (13 testes).
- `tests/mock/` contém o mock usado para testar a interface sem um projeto Supabase (seção 2).

Depois de conectar o Supabase real, faça um roteiro manual: criar conta → confirmar e-mail → promover admin → enviar orçamento com anexo → acompanhar protocolo → criar cliente e proposta → aprovar pelo portal → criar projeto, etapas e atualizações → trocar mensagens → verificar os e-mails.

## 10. Variáveis, segredos e integrações

| Onde | Nome | Obrigatório | Uso |
|---|---|---|---|
| `js/config.js` | `supabaseUrl`, `supabaseAnonKey` | Sim | Conexão com o Supabase |
| `js/config.js` | `siteUrl` | Recomendado | Links absolutos e redirecionamentos de e-mail |
| `js/config.js` | `company.*` | Recomendado | Contatos exibidos. WhatsApp já configurado: (21) 98507-2328 |
| `js/config.js` | `gaMeasurementId` | Não | Google Analytics 4 |
| Edge Functions | `RESEND_API_KEY`, `EMAIL_FROM` | Para e-mails | Envio pelo Resend |
| Edge Functions | `ADMIN_EMAIL` | Para e-mails | Quem recebe avisos de novos leads, respostas e mensagens |
| Edge Functions | `WEBHOOK_SECRET` | Para e-mails | Autentica os webhooks do banco |
| Edge Functions | `SITE_URL`, `ALLOWED_ORIGIN` | Recomendado | Links nos e-mails, redirecionamento de convites e CORS |

**WhatsApp:** os botões usam links `wa.me` com o número de `company.whatsapp`. Não há envio automático de mensagens por WhatsApp; isso exigiria a API oficial do WhatsApp Business (credenciais Meta) e não está implementado.

**Automação:** os webhooks do banco (seção 6.3) podem apontar também para ferramentas como n8n, Make ou Zapier, se a empresa quiser integrar com CRM, planilhas etc.

## 11. Conteúdo a revisar antes de publicar

- **`pages/sobre.html`:** o texto de história é genérico; personalize com a trajetória real da empresa (há um comentário no HTML indicando o trecho).
- **`pages/privacidade.html`:** política de privacidade (LGPD) modelo; revise com assessoria jurídica e inclua o CNPJ e o contato do encarregado.
- **Portfólio e depoimentos:** começam vazios e as seções ficam ocultas no site até existir conteúdo real publicado. Resultados de projetos só aparecem quando marcados como comprovados; depoimentos só podem ser publicados com autorização registrada.
- **Serviços:** o catálogo inicial (`seed.sql`) descreve os serviços oferecidos; ajuste textos, ordem e tecnologias pelo painel.
- **Dados de contato:** o WhatsApp (21) 98507-2328 já está configurado. E-mail, redes sociais, horário e CNPJ continuam vazios (e ocultos) até serem preenchidos em `js/config.js`.
