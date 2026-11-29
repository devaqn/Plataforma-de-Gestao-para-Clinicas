const crypto = require('crypto');

/**
 * Serializa uma seção crítica por chave de string usando advisory lock do
 * Postgres, escopado à transação (`pg_advisory_xact_lock` é liberado
 * automaticamente no COMMIT/ROLLBACK — não precisa de unlock manual).
 *
 * Usado para fechar a janela de corrida entre "checar conflito de horário"
 * e "gravar o agendamento": sem isso, duas requisições concorrentes (ex:
 * dois recepcionistas marcando pro mesmo profissional ao mesmo tempo)
 * poderiam ambas passar pela checagem antes de qualquer uma gravar,
 * resultando em duplo agendamento.
 *
 * `tx` deve ser o client de DENTRO de uma `prisma.$transaction(async (tx) => ...)`
 * — o lock só faz sentido associado a uma transação específica.
 *
 * pg_advisory_xact_lock aceita um bigint OU dois int4; usamos a forma de
 * dois int4 (derivados de um hash da chave) para não lidar com overflow de
 * sinal de bigint em JS.
 */
async function withAdvisoryLock(tx, key) {
  const hash = crypto.createHash('sha1').update(String(key)).digest();
  const key1 = hash.readInt32BE(0);
  const key2 = hash.readInt32BE(4);
  // O Prisma envia números do JS como bigint, e não existe a variante com dois
  // bigint: sem o cast o Postgres responde "function does not exist" (42883).
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${key1}::int4, ${key2}::int4)`;
}

module.exports = { withAdvisoryLock };
