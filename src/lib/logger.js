/**
 * Logger estruturado mínimo — sem dependência nova (pino/winston seriam
 * overkill pro volume de uma clínica pequena). Em produção emite uma linha
 * JSON por evento (fácil de agregar em CloudWatch/Datadog/Loki/o que for);
 * em dev, uma linha legível.
 *
 * Lê `process.env` diretamente (não `config/env.js`) de propósito: evita
 * dependência circular, já que o próprio env.js loga avisos de validação
 * da config antes de qualquer outro módulo existir.
 */
const NODE_ENV = process.env.NODE_ENV || 'development';
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const MIN_LEVEL = LEVELS[process.env.LOG_LEVEL] ?? LEVELS.info;

function emit(level, message, meta) {
  if (LEVELS[level] < MIN_LEVEL) return;

  const time = new Date().toISOString();
  const line = NODE_ENV === 'production'
    ? JSON.stringify({ time, level, message, ...meta })
    : `[${time}] ${level.toUpperCase()} ${message}${meta ? ' ' + JSON.stringify(meta) : ''}`;

  const out = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  out(line);
}

module.exports = {
  debug: (message, meta) => emit('debug', message, meta),
  info: (message, meta) => emit('info', message, meta),
  warn: (message, meta) => emit('warn', message, meta),
  error: (message, meta) => emit('error', message, meta),
};
