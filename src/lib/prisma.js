const { PrismaClient } = require('@prisma/client');

// Instância única do PrismaClient compartilhada por toda a aplicação
const prisma = new PrismaClient();

module.exports = prisma;
