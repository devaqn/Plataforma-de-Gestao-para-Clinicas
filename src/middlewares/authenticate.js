const jwt = require('jsonwebtoken');
const env = require('../config/env');
const usersRepository = require('../modules/users/users.repository');
const AppError = require('../errors/AppError');

/**
 * Valida o Bearer token e carrega o usuário do banco.
 *
 * Busca no banco (e não só no payload do token) para que desativar um
 * usuário (active = false) revogue o acesso imediatamente, mesmo com
 * token ainda válido. Mesma lógica para tokenVersion: se o usuário fez
 * logout (POST /auth/logout incrementa tokenVersion) depois que este token
 * foi emitido, a versão do payload não bate mais com a do banco — rejeitado
 * mesmo sem ter expirado.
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

  const user = await usersRepository.findByIdForAuth(payload.sub);

  if (!user || !user.active) {
    throw AppError.unauthorized('Usuário inexistente ou desativado');
  }
  if (user.tokenVersion !== payload.tokenVersion) {
    throw AppError.unauthorized('Sessão encerrada — faça login novamente');
  }

  req.user = { id: user.id, clinicId: user.clinicId, role: user.role, name: user.name };
  next();
}

module.exports = authenticate;
