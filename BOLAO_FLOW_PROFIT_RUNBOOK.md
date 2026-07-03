# BOLÃO FLOW-PROFIT --- Technical Runbook

> Documento vivo do projeto. Atualize sempre que houver mudanças.

## Visão Geral

Aplicação de bolão da Copa desenvolvida em Next.js, publicada na Vercel,
utilizando Supabase/PostgreSQL, Prisma, API-Football e Evolution API.

## Arquitetura

``` text
Usuário
   │
bolao.flow-profit.com
   │
Vercel (Next.js)
   │
├── Supabase (PostgreSQL)
├── API-Football
└── Evolution API
```

## Serviços Utilizados

  Serviço             Finalidade
  ------------------- ---------------------------------------
  GitHub              Código-fonte
  Vercel              Hospedagem do Next.js
  Supabase            PostgreSQL
  Prisma              ORM
  WordPress.com       Domínio e DNS
  Cloudflare Tunnel   Exposição temporária da Evolution API
  Docker Desktop      Containers locais
  Evolution API       Integração WhatsApp
  API-Football        Jogos e placares

## GitHub

-   Repositório: `lgbth808/bolao.flow-profit`
-   Branch principal: `main`

Fluxo:

``` bash
git add .
git commit -m "Descrição"
git push origin main
```

## Deploy

Build:

``` bash
npm run build:postgres
```

Deploy automático pela Vercel após push.

## Variáveis da Vercel

-   DATABASE_URL
-   ADMIN_PASSWORD
-   ADMIN_SESSION_SECRET
-   PLAYER_PIN_SECRET
-   CRON_SECRET

> Nunca registrar valores reais neste arquivo.

## Banco

Produção usa:

    prisma-postgres/schema.prisma

Não utilizar SQLite em produção.

## Supabase

-   PostgreSQL
-   Migrações via Prisma
-   Seed apenas em ambiente controlado.

## Evolution API

Versão validada: 2.3.7

Instância:

    bolao

Endpoint principal:

    POST /message/sendText/{instance}

Payload:

``` json
{
  "number": "5591999999999",
  "text": "Mensagem"
}
```

## Cloudflare Tunnel

Durante desenvolvimento:

``` bash
cloudflared tunnel --url http://localhost:8080
```

URL gerada é temporária.

Produção recomendada:

    https://evolution.flow-profit.com

## WordPress

Mantém o domínio `flow-profit.com`.

Registro DNS principal:

-   bolao → Vercel

## Docker

Containers:

-   Evolution API
-   PostgreSQL
-   Redis

## APIs

### API-Football

Atualiza: - jogos - horários - placares - fixture ID

### Evolution API

Envia: - confirmação de cadastro - confirmação de palpite - edição -
exclusão - novo jogo - vencedores

## Checklist antes de publicar

-   Build OK
-   Deploy OK
-   Supabase OK
-   Admin OK
-   API-Football OK
-   Evolution API OK
-   WhatsApp OK

## Roadmap

### Fase 1

-   UX/UI

### Fase 2

-   Automações

### Fase 3

-   Analytics

### Fase 4

-   Produção Enterprise

## Histórico

Registrar aqui decisões importantes, mudanças de arquitetura, comandos
relevantes e problemas resolvidos.
