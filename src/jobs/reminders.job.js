const cron = require('node-cron');
const env = require('../config/env');
const notificationsService = require('../modules/notifications/notifications.service');
const logger = require('../lib/logger');

/**
 * Agenda o disparo periódico dos lembretes de confirmação. Roda a cada
 * REMINDER_CRON (default: a cada 15 min). Cada rodada pega as consultas que
 * entraram na janela de ~24h e ainda não foram lembradas.
 */
function scheduleReminders() {
  if (!env.remindersEnabled) {
    logger.info('reminders desabilitado (REMINDERS_ENABLED=false)');
    return null;
  }

  const task = cron.schedule(env.reminderCron, async () => {
    try {
      await notificationsService.sendDueReminders();
    } catch (err) {
      logger.error('erro na rodada do job de reminders', { error: err.message });
    }
  });

  logger.info('reminders job agendado', { cron: env.reminderCron });
  return task;
}

module.exports = { scheduleReminders };
