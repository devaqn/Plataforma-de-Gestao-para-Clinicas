const cron = require('node-cron');
const env = require('../config/env');
const notificationsService = require('../modules/notifications/notifications.service');

/**
 * Agenda o disparo periódico dos lembretes de confirmação. Roda a cada
 * REMINDER_CRON (default: a cada 15 min). Cada rodada pega as consultas que
 * entraram na janela de ~24h e ainda não foram lembradas.
 */
function scheduleReminders() {
  if (!env.remindersEnabled) {
    console.log('[reminders] desabilitado (REMINDERS_ENABLED=false)');
    return null;
  }

  const task = cron.schedule(env.reminderCron, async () => {
    try {
      await notificationsService.sendDueReminders();
    } catch (err) {
      console.error('[reminders] erro na rodada do job:', err.message);
    }
  });

  console.log(`[reminders] job agendado (${env.reminderCron})`);
  return task;
}

module.exports = { scheduleReminders };
