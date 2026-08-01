const app = require('./app');
const env = require('./config/env');
const prisma = require('./lib/prisma');
const whatsapp = require('./integrations/whatsapp');
const notificationsService = require('./modules/notifications/notifications.service');
const { scheduleReminders } = require('./jobs/reminders.job');
const logger = require('./lib/logger');

async function bootstrap() {
  // 1) Sobe a integração de WhatsApp (stub por padrão) e registra o handler
  //    que interpreta as respostas SIM/NÃO dos pacientes.
  try {
    await whatsapp.start();
    notificationsService.registerInboundHandler();
  } catch (err) {
    // Falha no WhatsApp não derruba a API — o resto do sistema funciona sem ele
    logger.error('whatsapp não iniciou', { error: err.message });
  }

  // 2) Agenda o job de lembretes de confirmação (24h antes)
  scheduleReminders();

  // 3) Sobe o servidor HTTP
  const server = app.listen(env.port, () => {
    logger.info('API ouvindo', { port: env.port, env: env.nodeEnv });
  });

  // Encerramento gracioso: fecha HTTP e desconecta do banco
  const shutdown = async (signal) => {
    logger.info('encerrando', { signal });
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Falha no bootstrap', { error: err.message, stack: err.stack });
  process.exit(1);
});
