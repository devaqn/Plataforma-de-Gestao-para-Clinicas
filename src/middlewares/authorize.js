const AppError = require('../errors/AppError');

/**
 * Restringe a rota aos roles informados. Usar sempre DEPOIS do authenticate.
 *
 * Ex: router.post('/', authorize('OWNER', 'RECEPTIONIST'), controller.create)
 *
 * Isto cobre o controle por rota; checagens que dependem de dados (ex:
 * "profissional só vê o próprio prontuário") ficam nos services, que têm
 * acesso ao registro em questão.
 */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      throw AppError.unauthorized();
    }
    if (!roles.includes(req.user.role)) {
      throw AppError.forbidden();
    }
    next();
  };
}

module.exports = authorize;
