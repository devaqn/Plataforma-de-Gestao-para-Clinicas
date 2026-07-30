const jwt = require('jsonwebtoken');
const env = require('../config/env');
const prisma = require('../lib/prisma');
const AppError = require('../errors/AppError');

/**
 * Valida o Bearer token e carrega o usuário do banco.
 *
 * Busca no banco (e não só no payload do token) para que desativar um
 * usuário (active = false) revogue o acesso imediatamente, mesmo com
 * token ainda válido.
 *
 * req.user = { id, clinicId, role, name } — o clinicId daqui é a ÚNICA
 * fonte de tenant em toda a aplicação.
 */
async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw AppError.unauthorized('Token não informado');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw AppError.unauthorized('Token inválido ou expirado');
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, clinicId: true, role: true, name: true, active: true },
  });

  if (!user || !user.active) {
    throw AppError.unauthorized('Usuário inexistente ou desativado');
  }

  req.user = { id: user.id, clinicId: user.clinicId, role: user.role, name: user.name };
  next();
}

module.exports = authenticate;
