require('dotenv').config();

// Usa console.warn diretamente (não src/lib/logger.js) de propósito: o
// logger lê NODE_ENV do próprio process.env pra evitar depender deste
// módulo — se este arquivo importasse o logger, teríamos um ciclo
// (env -> logger -> env). Só estes dois avisos de validação ficam assim.
const env = {
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  remindersEnabled: process.env.REMINDERS_ENABLED !== 'false',
  reminderCron: process.env.REMINDER_CRON || '*/15 * * * *',
  nodeEnv: process.env.NODE_ENV || 'development',
  // Lista separada por vírgula de origens permitidas (ex: "https://app.clinica.com,https://admin.clinica.com").
  // Vazio em produção = nenhuma origem liberada (fail-closed) até ser configurado explicitamente.
  corsOrigins: (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean),
  // Timezone padrão usada para cálculos de "dia" (dashboard) e formatação de
  // mensagens do WhatsApp quando a clínica não tiver timezone própria configurada.
  defaultTimezone: process.env.DEFAULT_TIMEZONE || 'America/Sao_Paulo',
};

if (!env.jwtSecret) {
  if (env.nodeEnv === 'production') {
    throw new Error('JWT_SECRET é obrigatório em produção');
  }
  // Fallback apenas para desenvolvimento local
  env.jwtSecret = 'dev-secret-inseguro';
}

if (env.nodeEnv === 'production' && env.corsOrigins.length === 0) {
  console.warn(
    '[env] CORS_ORIGIN não configurado em produção — nenhuma origem de browser será liberada.'
  );
}

try {
  // eslint-disable-next-line no-new
  new Intl.DateTimeFormat('en-US', { timeZone: env.defaultTimezone });
} catch {
  console.warn(`[env] DEFAULT_TIMEZONE "${env.defaultTimezone}" inválido — usando "UTC".`);
  env.defaultTimezone = 'UTC';
}

module.exports = env;
