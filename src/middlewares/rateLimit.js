const rateLimit = require('express-rate-limit');

/**
 * Limite para as rotas de autenticação (login e registro de clínica) — o
 * alvo típico de força bruta de senha. 20 tentativas / 15 min por IP é
 * folgado o bastante para uso normal (equipe pequena) e apertado o bastante
 * para inviabilizar tentativa e erro automatizado.
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' },
});

module.exports = { authLimiter };
