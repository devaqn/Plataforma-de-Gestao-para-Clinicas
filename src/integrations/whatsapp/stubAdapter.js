/**
 * Implementação stub do adapter de WhatsApp.
 *
 * Não conecta em lugar nenhum — só registra no log o que seria enviado.
 * Serve para desenvolver e testar o fluxo de lembrete/confirmação sem
 * subir uma sessão de WhatsApp. Mantém a mesma interface do adapter real.
 */
const logger = require('../../lib/logger');

let messageHandler = null;

async function start() {
  logger.info('whatsapp:stub adapter iniciado (nenhuma conexão real)');
}

async function sendMessage(phone, text) {
  logger.info('whatsapp:stub envio simulado', { phone, text });
  return { ok: true, stub: true };
}

function onMessage(handler) {
  messageHandler = handler;
}

/**
 * Helper só do stub: simula uma resposta recebida do paciente, útil para
 * testar o fluxo de confirmação manualmente (ex: chamar de um script ou REPL).
 */
async function simulateIncoming(phone, text) {
  if (messageHandler) return messageHandler({ phone, text });
}

module.exports = { start, sendMessage, onMessage, simulateIncoming };
