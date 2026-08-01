const { z } = require('zod');

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

// Schema de query reutilizável — cada módulo faz
// `paginationQuerySchema.extend({ ...seus outros filtros })`.
const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

function toSkipTake({ page, pageSize }) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}

function buildMeta({ page, pageSize, total }) {
  return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

module.exports = { paginationQuerySchema, toSkipTake, buildMeta, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE };
