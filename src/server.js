const app = require('./app');
const env = require('./config/env');
const prisma = require('./lib/prisma');
const whatsapp = require('./integrations/whatsapp');
const notificationsService = require('./modules/notifications/notifications.service');
const { scheduleReminders } = require('./jobs/reminders.job');

async function bootstrap() {
  // 1) Sobe a integração de WhatsApp (stub por padrão) e registra o handler
  //    que interpreta as respostas SIM/NÃO dos pacientes.
  try {
    await whatsapp.start();
    notificationsService.registerInboundHandler();
  } catch (err) {
    // Falha no WhatsApp não derruba a API — o resto do sistema funciona sem ele
    console.error('[whatsapp] não iniciou:', err.message);
  }

  // 2) Agenda o job de lembretes de confirmação (24h antes)
  scheduleReminders();

  // 3) Sobe o servidor HTTP
  const server = app.listen(env.port, () => {
    console.log(`API ouvindo em http://localhost:${env.port} (${env.nodeEnv})`);
  });

  // Encerramento gracioso: fecha HTTP e desconecta do banco
  const shutdown = async (signal) => {
    console.log(`\n${signal} recebido, encerrando...`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('Falha no bootstrap:', err);
  process.exit(1);
});
