/**
 * Valida body/query/params com um schema Zod e guarda o resultado tipado em
 * req.validated[origem]. Não sobrescreve req.query (read-only no Express 5).
 *
 * Erros de validação são lançados como ZodError e traduzidos em 400 pelo
 * errorHandler.
 */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const parsed = schema.parse(req[source]);
    req.validated = req.validated || {};
    req.validated[source] = parsed;
    next();
  };
}

module.exports = validate;
