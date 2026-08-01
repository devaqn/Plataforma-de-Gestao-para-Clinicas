const { ZodError } = require('zod');
const { Prisma } = require('@prisma/client');
const AppError = require('../errors/AppError');
const env = require('../config/env');
const logger = require('../lib/logger');

function notFound(req, res) {
  res.status(404).json({ error: 'Rota não encontrada' });
}

// Tradução central de erros para respostas JSON.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Erros de negócio lançados pelos services
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  // Erros de validação de entrada
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Dados inválidos',
      details: err.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
    });
  }

  // Erros conhecidos do Prisma
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Registro duplicado (violação de unicidade)' });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Registro não encontrado' });
    }
    if (err.code === 'P2003') {
      return res.status(409).json({ error: 'Operação bloqueada: registro possui vínculos' });
    }
  }

  logger.error('erro não tratado', {
    error: err.message, stack: err.stack, method: req.method, path: req.originalUrl,
  });
  res.status(500).json({
    error: 'Erro interno',
    ...(env.nodeEnv !== 'production' && { detail: err.message }),
  });
}

module.exports = { notFound, errorHandler };
