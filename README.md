# Plataforma de Gestão para Clínicas

API para clínicas pequenas com múltiplos profissionais (fisioterapia,
odontologia, estética — 3 a 8 profissionais). Agenda, prontuário, cálculo de
repasse e confirmação de consulta por WhatsApp.

**Stack:** Node.js + Express 5 + Prisma + PostgreSQL, JWT, node-cron, Baileys
(via adapter plugável).

---

## Arquitetura em 30 segundos

- **Multi-tenancy por `clinicId` em banco compartilhado.** Toda linha carrega
  `clinicId`; toda query é escopada por ele. O `clinicId` **nunca** vem do
  request — sai sempre do JWT do usuário autenticado. (Ver "Decisões" abaixo.)
- **Separação em camadas:** `routes` → `controller` → `service` → `repository`.
  - *routes*: autenticação + autorização por role (middleware) + validação (Zod)
  - *controller*: só adapta HTTP ↔ service
  - *service*: regra de negócio e controle de acesso fino (por dado)
  - *repository*: acesso ao Prisma, sempre recebendo `clinicId`
- **Permissão em duas camadas:** `authorize(...roles)` barra por rota; o service
  refina o que depende do dado (ex: profissional só vê o próprio prontuário).

```
src/
  config/         env
  lib/            prisma (client singleton), logger, pagination, timezone, advisoryLock
  errors/         AppError
  middlewares/    authenticate, authorize, validate, errorHandler, rateLimit
  modules/
    auth/         registro de clínica+owner, login, logout, /me
    users/        equipe da clínica (owner gerencia)
    patients/     CRUD de pacientes
    appointments/ agenda, status, cálculo de Payment ao concluir
    records/      prontuário (owner + profissional dono)
    payments/     quitação de repasse (owner)
    reports/      relatório financeiro mensal (owner)
    dashboard/    painel por role
    notifications/ lembrete 24h + parser de resposta SIM/NÃO
  integrations/
    whatsapp/     adapter (stub | baileys)
  jobs/           cron de lembretes
  app.js          wiring das rotas
  server.js       bootstrap (whatsapp + cron + http)
```

---

## Setup

Pré-requisito: **PostgreSQL**. Sem Postgres local, use o `docker-compose.yml`
do repo (sobe só o banco):

```bash
docker compose up db
```

Ou, sem Docker Compose, um container avulso:

```bash
docker run --name clinica-pg -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=clinica -p 5432:5432 -d postgres:16
```

Depois:

```bash
npm install
cp .env.example .env          # ajuste DATABASE_URL e JWT_SECRET
npx prisma migrate dev --name init   # cria as tabelas
npm run seed                  # dados de teste (opcional)
npm run dev                   # sobe a API em http://localhost:3000
```

> Se o `npm install` não rodar o postinstall do Prisma (aviso de allow-scripts),
> rode `npx prisma generate` manualmente.

### Variáveis de ambiente

Além de `DATABASE_URL`/`JWT_SECRET`, veja `.env.example`:

| Variável            | Default             | Efeito                                                    |
|---------------------|----------------------|------------------------------------------------------------|
| `CORS_ORIGIN`        | *(vazio)*            | Origens de browser liberadas, separadas por vírgula. Vazio = nenhuma (fail-closed) — **configure antes de produção**. |
| `DEFAULT_TIMEZONE`   | `America/Sao_Paulo`  | Usada no cálculo de "hoje" do dashboard e nas mensagens de WhatsApp. |
| `REMINDERS_ENABLED`  | `true`                | Liga/desliga o job de lembrete.                            |
| `REMINDER_CRON`      | `*/15 * * * *`        | Frequência do job de lembrete.                              |
| `LOG_LEVEL`          | `info`                | `debug` \| `info` \| `warn` \| `error` — ver seção Logging. |

### Testes

```bash
npm test               # unitários — não tocam banco, sempre rodam
npm run test:integration   # precisa de Postgres real (DATABASE_URL migrado);
                            # sem banco, pula com aviso em vez de falhar
```

Os unitários (`test/unit/`) cobrem a matriz de permissão, o cálculo de
repasse (arredondamento, congelamento do percentual), a matemática de
conflito de horário, o timezone do dashboard e o parser SIM/NÃO do WhatsApp —
tudo mockando no limite do repository, nunca o Prisma bruto (os métodos do
`PrismaClient` só populam de verdade depois de uma conexão real, então mock
neles é frágil; toda regra de negócio é testável sem banco por construção).

O de integração (`test/integration/doubleBooking.test.js`) é o único capaz de
provar de verdade que o advisory lock serializa duas requisições concorrentes
de agendamento — isso exige um Postgres real (`pg_advisory_xact_lock`), por
isso fica separado dos unitários.

### Docker

```bash
docker compose up --build   # banco + API já migrada, em http://localhost:3000
```

O `Dockerfile` é multi-stage (gera o Prisma Client dentro do build, contra o
Linux do container — evita mismatch de binário com o SO do dev) e o
`docker-entrypoint.sh` roda `prisma migrate deploy` antes de subir o server.

> **Não pude buildar/rodar o Dockerfile nesta máquina** (sem Docker
> instalado) — só revisei sintaxe manualmente. Primeira vez que rodar,
> confirme que builda e sobe antes de confiar nele.

### Logging

`src/lib/logger.js` — estruturado, sem dependência nova (pino/winston seriam
overkill pro volume de uma clínica pequena). Em produção emite uma linha
JSON por evento (`{ time, level, message, ...meta }`, fácil de agregar em
CloudWatch/Datadog/Loki/etc.); fora de produção, uma linha legível. Nível
mínimo configurável via `LOG_LEVEL`.

### CI

`.github/workflows/ci.yml` — sobe um Postgres efêmero (service container),
roda `prisma db push` (banco de CI descartável, não precisa de migração
versionada), `npm test`, `npm run test:integration` (contra o Postgres real
do job — isso SIM prova o advisory lock) e `npm audit`.

> **Não pude verificar que este workflow roda de verdade** — este diretório
> não é um repositório git (`git init` nunca foi rodado) e não há conta de
> CI conectada. Revisei a sintaxe manualmente; confirme numa PR real antes
> de confiar nele como gate de deploy.

### Usuários do seed (senha `senha123`)

| Role         | E-mail                | Vê                                            |
|--------------|-----------------------|-----------------------------------------------|
| OWNER        | owner@clinica.dev     | tudo (agenda, prontuários, financeiro)        |
| RECEPTIONIST | recepcao@clinica.dev  | agenda de todos, **sem** prontuário/financeiro|
| PROFESSIONAL | carla@clinica.dev     | só a própria agenda + próprios prontuários    |
| PROFESSIONAL | diego@clinica.dev     | idem                                          |

---

## API

Autenticação: `Authorization: Bearer <token>` (obtido em `/auth/login`).

Toda rota de listagem aceita `?page` (default 1) e `?pageSize` (default 20,
máximo 100) e devolve `{ data: [...], pagination: { page, pageSize, total,
totalPages } }` em vez de um array puro.

### Auth
| Método | Rota                    | Quem        | Descrição                       |
|--------|-------------------------|-------------|---------------------------------|
| POST   | `/auth/register-clinic` | público     | cria clínica + owner (onboarding)|
| POST   | `/auth/login`           | público     | retorna `{ token, user }`       |
| POST   | `/auth/logout`          | autenticado | invalida todos os tokens ativos do usuário (ver `tokenVersion` nas Decisões) |
| GET    | `/auth/me`              | autenticado | usuário + clínica atual         |

### Users (equipe)
| Método | Rota          | Quem  | Descrição                          |
|--------|---------------|-------|------------------------------------|
| GET    | `/users`      | todos | lista paginada (campos sensíveis filtrados) |
| GET    | `/users/:id`  | owner / próprio | detalhe                  |
| POST   | `/users`      | owner | cria recepção ou profissional      |
| PATCH  | `/users/:id`  | owner | edita / ativa-desativa / comissão  |

### Patients
| Método | Rota             | Quem                | Descrição            |
|--------|------------------|---------------------|----------------------|
| GET    | `/patients`      | todos               | lista paginada (`?search=`) |
| GET    | `/patients/:id`  | todos               | detalhe              |
| POST   | `/patients`      | owner, recepção     | cadastra             |
| PUT    | `/patients/:id`  | owner, recepção     | edita                |
| DELETE | `/patients/:id`  | owner               | remove (409 se tem histórico) |

### Appointments (agenda)
| Método | Rota                       | Quem            | Descrição                              |
|--------|----------------------------|-----------------|----------------------------------------|
| GET    | `/appointments`            | todos*          | lista paginada (`?from&to&professionalId&status`)|
| GET    | `/appointments/:id`        | todos*          | detalhe                                |
| POST   | `/appointments`            | owner, recepção | marca (checa conflito de horário)      |
| PATCH  | `/appointments/:id`        | owner, recepção | remarca/edita                          |
| PATCH  | `/appointments/:id/status` | por role**      | muda status                            |

\* profissional é restrito à própria agenda pelo service.
\** matriz role×status no service: recepção **não** conclui (COMPLETED);
profissional só age na própria agenda. **Marcar COMPLETED gera o `Payment`**
na mesma transação.

> `value` é **string decimal** (ex: `"150.00"`), não number — um float JSON
> pode corromper valor monetário antes mesmo de virar `Prisma.Decimal`.
>
> Criar/remarcar roda dentro de uma transação com **advisory lock do
> Postgres** por profissional (`src/lib/advisoryLock.js`): sem isso, duas
> requisições simultâneas (dois recepcionistas marcando pro mesmo
> profissional ao mesmo tempo) poderiam ambas passar pela checagem de
> conflito antes de qualquer uma gravar — duplo agendamento. Prova disso só
> com banco real: `test/integration/doubleBooking.test.js`.

### Records (prontuário)
| Método | Rota           | Quem                     | Descrição                    |
|--------|----------------|--------------------------|------------------------------|
| GET    | `/records`     | owner, profissional      | lista paginada (`?patientId=`) |
| GET    | `/records/:id` | owner, profissional dono | detalhe                      |
| POST   | `/records`     | owner, profissional dono | cria (1 por atendimento)     |
| PUT    | `/records/:id` | owner, profissional dono | edita                        |

> **Recepção não acessa prontuário** — barrada na rota **e** no service.

### Payments / Reports / Dashboard
| Método | Rota                              | Quem  | Descrição                          |
|--------|-----------------------------------|-------|------------------------------------|
| GET    | `/payments/:appointmentId`        | owner | detalhe do pagamento/repasse       |
| PATCH  | `/payments/:appointmentId/settle` | owner | marca repasse como pago (`method`) |
| GET    | `/reports/monthly?year&month`     | owner | faturamento + repasse por profissional |
| GET    | `/dashboard`                      | todos | painel conforme o role             |

---

## Cálculo de repasse

Ao mudar um atendimento para `COMPLETED`, o service cria um `Payment` na mesma
transação:

```
professionalShare = value * (commissionPercent / 100)   // arredondado a 2 casas
clinicShare       = value - professionalShare
```

O percentual aplicado é **congelado** em `Payment.commissionPercentApplied` —
se o owner mudar a comissão depois, o histórico não é reescrito. Tudo com
`Prisma.Decimal` (sem float). O relatório mensal agrega por profissional e
separa repasse **a receber** (pagamentos com `paidAt` null) do **já pago**.

---

## WhatsApp (confirmação de consulta)

O sistema não depende do Baileys diretamente — fala com um **adapter** de
interface mínima (`start`, `sendMessage`, `onMessage`):

- **`stubAdapter`** (padrão): só loga no console. Todo o fluxo roda sem WhatsApp.
- **`baileysAdapter`**: esqueleto comentado para você colar sua lógica de
  Baileys existente. Ao terminar, troque a linha em
  `src/integrations/whatsapp/index.js`.

**Fluxo:** o job (`node-cron`, `REMINDER_CRON`) roda periodicamente, pega
consultas na janela de ~24h ainda não lembradas (`reminderSentAt` null), envia
a confirmação e marca como enviada (idempotente). Quando o paciente responde
**SIM/NÃO**, `notifications.service` acha a consulta e confirma/cancela.

Para testar sem WhatsApp real, use `stubAdapter.simulateIncoming(phone, 'sim')`.

---

## Decisões de arquitetura (trade-offs)

**Multi-tenancy: `clinicId` em banco compartilhado** (escolhido) vs. banco por
clínica. Para dezenas/centenas de clínicas pequenas, banco compartilhado é
muito mais simples de operar (uma migração, um pool, um deploy) e o custo é
disciplina de escopo — garantida aqui concentrando todo acesso nos
repositories, que sempre recebem `clinicId` vindo do JWT. Banco separado só
compensaria com exigência de isolamento físico (ex: contrato/regulatório), ao
custo de operação bem mais pesada. **Se esse requisito aparecer, a troca é
localizada:** só os repositories mudam.

**JWT carrega só `sub`, `clinicId`, `role`;** dados mutáveis (comissão,
`active`) são lidos do banco a cada request, então desativar um usuário revoga
o acesso na hora, sem esperar o token expirar.

**Status finais geram efeito colateral no service, não em trigger de banco:**
`COMPLETED` cria `Payment` em transação. Fica explícito no código e testável.

**Toda chamada ao Prisma fica no repository — nunca no service.** Não é só
estilo: os métodos do `PrismaClient` (`update`, `create`, `$transaction`...)
começam como placeholders `undefined` até a primeira conexão real com o
banco, então mockar `prisma.*` direto num teste unitário é frágil por
construção. Descoberto ao testar `setStatus`/`confirmFromWhatsApp` (que
originalmente furavam a camada); a correção (mover pra
`appointmentsRepository.completeWithPayment` /
`.confirmIfScheduled` / `.cancel`, `patientsRepository.findByPhoneSuffix`)
resolveu o teste **e** consertou uma inconsistência de camada.

**Duplo agendamento: advisory lock, não constraint de banco.** Uma exclusion
constraint do Postgres resolveria no schema, mas exigiria a extensão
`btree_gist` e sintaxe que o Prisma não gera nativamente (precisaria de SQL
raw na migração). `pg_advisory_xact_lock` por `professionalId`, preso à
transação (libera sozinho no commit/rollback), resolve com Prisma puro e é
fácil de entender/depurar.

**Logout via `tokenVersion`, não refresh token.** JWT é stateless por
natureza — não dá pra revogar um token específico sem guardar algum estado.
Em vez de um sistema completo de refresh token (par access/refresh,
rotação, tabela de sessões), `User.tokenVersion` é um contador simples:
o JWT carrega a versão vigente no momento do login; `authenticate` rejeita
qualquer token cuja versão não bata mais com a do banco.
`POST /auth/logout` incrementa. Trade-off: granularidade é "todos os
dispositivos do usuário", não "esta sessão específica" — proporcional ao
tamanho do problema (clínica pequena, sem necessidade real de multi-sessão
com logout seletivo). Requer migração nova (`tokenVersion Int @default(0)`
em `User`) — ver checklist abaixo.

**Paginação: `page`/`pageSize` offset-based, não cursor.** Cursor-based
pagination é mais robusto sob escrita concorrente, mas é complexidade que
não se paga no volume de uma clínica pequena (algumas dezenas a poucas
centenas de registros por listagem). `page`/`pageSize` com `skip`/`take` do
Prisma é direto de entender e implementar.

## Checklist de produção

Três categorias, honestas sobre o que dá pra confiar direto e o que ainda
precisa de olho antes de ir ao ar.

### ✅ Feito e verificado nesta máquina (código + testes rodaram de verdade)

- Seed recusa rodar com `NODE_ENV=production` sem `--force` (apagava tudo sem aviso)
- CORS fail-closed (`CORS_ORIGIN` explícito, não `cors()` aberto pra qualquer origem)
- Rate limit em `/auth`
- `helmet`
- Valor monetário como string decimal (sem risco de float na borda JSON)
- Timezone do dashboard correto mesmo com servidor rodando em UTC
- `npm audit`: 0 vulnerabilidades
- Paginação em todas as listagens (`page`/`pageSize`, máx. 100/página)
- Logging estruturado (`src/lib/logger.js`), sem `console.*` solto fora de uma exceção documentada em `env.js`
- 104 testes unitários passando (permissão, financeiro, conflito de horário, timezone, parser de WhatsApp, paginação, logger, auth/tokenVersion)
- `node -e "require('./src/app')"` sobe sem erro; todas as rotas montadas

### ⚠️ Escrito com cuidado, mas nunca provado contra infra real

- **Migração do Prisma nunca rodou.** Não existe nenhuma migração commitada
  ainda (`prisma/migrations/` está vazio) — inclui o `tokenVersion` novo do
  logout. Primeiro passo real: `npx prisma migrate dev --name init` contra
  um Postgres de verdade.
- **Race condition do advisory lock nunca foi provada de verdade.**
  `test/integration/doubleBooking.test.js` está pronto e correto por
  inspeção, mas só executou no modo "pulou, sem banco" aqui.
- **`Dockerfile`/`docker-compose.yml` nunca foram buildados.** Revisão só
  manual da sintaxe.
- **`.github/workflows/ci.yml` nunca rodou.** Este diretório nem é um
  repositório git ainda (`git init` não foi feito) — sintaxe revisada
  manualmente, não executada.

  **Por que não tem Postgres nesta máquina, especificamente:** não é só
  "falta instalar". Tentei rodar um Postgres real embarcado (pacote
  `embedded-postgres`, baixa o binário oficial do Windows, sem Docker) —
  o `initdb` funcionou, mas o `pg_ctl start` recusou com:
  > *"Execution of PostgreSQL by a user with administrative permissions is
  > not permitted."*

  É o próprio Postgres se recusando a rodar como a conta `Administrator`
  do Windows (proteção de segurança do PostgreSQL, não bug do pacote) — o
  usuário desta máquina é literalmente a conta administradora embutida do
  Windows. **Isso não é algo pra contornar** (bypassar essa checagem
  enfraqueceria uma proteção real). Três saídas legítimas: rodar como um
  usuário Windows não-administrador; usar Docker/WSL (o processo do
  Postgres roda isolado dentro do container, como um usuário não-root
  interno, então o Dockerfile deste projeto já resolve isso sozinho assim
  que Docker estiver instalado); ou apontar `DATABASE_URL` pra um Postgres
  remoto/gerenciado (Neon, Railway, RDS etc.).

  Assim que resolver isso (Docker é o caminho mais direto, já que o
  `docker-compose.yml` já está pronto):
  ```bash
  docker compose up db                              # sobe o Postgres
  npx prisma migrate dev --name init                # cria TODAS as tabelas, incl. tokenVersion
  npm run test:integration                          # prova o advisory lock de verdade
  docker compose up --build                         # prova o Dockerfile de verdade
  git init && git add -A && git commit -m "init"    # só aí o CI passa a valer algo
  ```

### 🧭 Não implementado — depende de decisão/infra que não é só código

- **Monitoramento/alerting.** Não builtei um `/metrics` nem integrei
  Sentry/Datadog/etc. — é uma escolha de ferramenta + conta que é sua, não
  algo pra eu decidir. O logger estruturado já deixa o terreno pronto pra
  plugar qualquer uma (JSON em produção, fácil de mandar pra qualquer
  agregador).
- **Backup automatizado do Postgres.** Depende de onde/como você hospeda —
  a maioria dos provedores gerenciados (RDS, Railway, Render, Neon...) já
  oferece backup automático nativo; se for Postgres autogerenciado, é um
  cron com `pg_dump` + um destino de armazenamento. Não implementei porque
  a resposta certa depende inteiramente de uma decisão de deploy que ainda
  não foi tomada.

### O que mudou na API por causa deste hardening (avisos de breaking change)

- Toda listagem agora devolve `{ data, pagination }` em vez de array puro —
  qualquer client que já consumisse `GET /patients` etc. direto como array
  precisa mudar para ler `.data`.
- Token emitido **antes** desta atualização deixa de funcionar assim que o
  código novo subir (não carrega `tokenVersion` no payload) — force um
  re-login depois do deploy.
