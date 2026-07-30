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
  lib/            prisma client (singleton)
  errors/         AppError
  middlewares/    authenticate, authorize, validate, errorHandler
  modules/
    auth/         registro de clínica+owner, login, /me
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

Pré-requisito: **PostgreSQL**. Sem Postgres local, a forma mais rápida é Docker:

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

### Auth
| Método | Rota                    | Quem        | Descrição                       |
|--------|-------------------------|-------------|---------------------------------|
| POST   | `/auth/register-clinic` | público     | cria clínica + owner (onboarding)|
| POST   | `/auth/login`           | público     | retorna `{ token, user }`       |
| GET    | `/auth/me`              | autenticado | usuário + clínica atual         |

### Users (equipe)
| Método | Rota          | Quem  | Descrição                          |
|--------|---------------|-------|------------------------------------|
| GET    | `/users`      | todos | lista (campos sensíveis filtrados) |
| GET    | `/users/:id`  | owner / próprio | detalhe                  |
| POST   | `/users`      | owner | cria recepção ou profissional      |
| PATCH  | `/users/:id`  | owner | edita / ativa-desativa / comissão  |

### Patients
| Método | Rota             | Quem                | Descrição            |
|--------|------------------|---------------------|----------------------|
| GET    | `/patients`      | todos               | lista (`?search=`)   |
| GET    | `/patients/:id`  | todos               | detalhe              |
| POST   | `/patients`      | owner, recepção     | cadastra             |
| PUT    | `/patients/:id`  | owner, recepção     | edita                |
| DELETE | `/patients/:id`  | owner               | remove (409 se tem histórico) |

### Appointments (agenda)
| Método | Rota                       | Quem            | Descrição                              |
|--------|----------------------------|-----------------|----------------------------------------|
| GET    | `/appointments`            | todos*          | lista (`?from&to&professionalId&status`)|
| GET    | `/appointments/:id`        | todos*          | detalhe                                |
| POST   | `/appointments`            | owner, recepção | marca (checa conflito de horário)      |
| PATCH  | `/appointments/:id`        | owner, recepção | remarca/edita                          |
| PATCH  | `/appointments/:id/status` | por role**      | muda status                            |

\* profissional é restrito à própria agenda pelo service.
\** matriz role×status no service: recepção **não** conclui (COMPLETED);
profissional só age na própria agenda. **Marcar COMPLETED gera o `Payment`**
na mesma transação.

### Records (prontuário)
| Método | Rota           | Quem                     | Descrição                    |
|--------|----------------|--------------------------|------------------------------|
| GET    | `/records`     | owner, profissional      | lista (`?patientId=`)        |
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
