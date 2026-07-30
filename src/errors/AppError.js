// Erro de negócio com status HTTP. Lançado pelos services e traduzido
// em resposta JSON pelo errorHandler.
class AppError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }

  static badRequest(message) {
    return new AppError(400, message);
  }

  static unauthorized(message = 'Não autenticado') {
    return new AppError(401, message);
  }

  static forbidden(message = 'Sem permissão para esta operação') {
    return new AppError(403, message);
  }

  static notFound(message = 'Recurso não encontrado') {
    return new AppError(404, message);
  }

  static conflict(message) {
    return new AppError(409, message);
  }
}

module.exports = AppError;
