/**
 * Adapter real de WhatsApp via Baileys — ESQUELETO para você plugar a
 * lógica que já tem pronta do outro projeto.
 *
 * A ideia: manter a MESMA interface do stub ({ start, sendMessage,
 * onMessage }) para que o resto da plataforma não precise mudar nada.
 * Aqui só ficam os detalhes de conexão/sessão do Baileys.
 *
 * Este arquivo NÃO é importado por padrão (o index.js usa o stub). Para
 * ativar:
 *   1) npm install @whiskeysockets/baileys qrcode-terminal
 *   2) cole/importe sua lógica de conexão existente nos pontos marcados
 *   3) troque em index.js: const adapter = require('./baileysAdapter')
 */

// const { makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');

let sock = null;
let messageHandler = null;

/** Converte telefone "11999998888" em JID do WhatsApp. Ajuste ao seu padrão. */
function toJid(phone) {
  const digits = String(phone).replace(/\D/g, '');
  // Assume número já com DDI (ex: 55 + DDD + número). Adapte se necessário.
  return `${digits}@s.whatsapp.net`;
}

async function start() {
  // ----------------------------------------------------------------------
  // PLUGAR AQUI: sua inicialização de sessão Baileys já pronta.
  // Exemplo do formato esperado:
  //
  // const { state, saveCreds } = await useMultiFileAuthState('.wa-session');
  // sock = makeWASocket({ auth: state });
  // sock.ev.on('creds.update', saveCreds);
  // sock.ev.on('connection.update', (u) => { ...reconexão... });
  //
  // sock.ev.on('messages.upsert', ({ messages }) => {
  //   for (const msg of messages) {
  //     if (msg.key.fromMe) continue;
  //     const phone = msg.key.remoteJid.split('@')[0];
  //     const text = msg.message?.conversation
  //       || msg.message?.extendedTextMessage?.text || '';
  //     if (messageHandler) messageHandler({ phone, text });
  //   }
  // });
  // ----------------------------------------------------------------------
  throw new Error('baileysAdapter.start() não implementado — plugue sua lógica de Baileys aqui');
}

async function sendMessage(phone, text) {
  if (!sock) throw new Error('WhatsApp não conectado');
  return sock.sendMessage(toJid(phone), { text });
}

function onMessage(handler) {
  // O notifications.service registra aqui o parser de "SIM/NÃO".
  messageHandler = handler;
}

module.exports = { start, sendMessage, onMessage, toJid };
