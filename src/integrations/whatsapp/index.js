/**
 * Adapter de WhatsApp — ponto único de integração.
 *
 * A plataforma NÃO conhece o Baileys diretamente. Ela fala com esta
 * interface mínima:
 *
 *   sendMessage(phone, text) -> Promise
 *   onMessage(handler)       -> registra callback para mensagens recebidas
 *   start()                  -> inicializa a conexão (no-op no stub)
 *
 * Por padrão usamos um stub que apenas loga no console — assim todo o
 * sistema roda de ponta a ponta sem depender do WhatsApp. Para plugar sua
 * lógica real de Baileys, veja baileysAdapter.js e troque a linha de export
 * no final deste arquivo.
 */

const stubAdapter = require('./stubAdapter');

// Troque para require('./baileysAdapter') quando for plugar o Baileys real.
const adapter = stubAdapter;

module.exports = adapter;
