const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../../lib/prisma');
const env = require('../../config/env');
const AppError = require('../../errors/AppError');

function signToken(user) {
  // O token carrega o mínimo: quem é (sub), de qual clínica e qual role.
  // Dados sensíveis ou mutáveis (comissão, active) ficam fora — são lidos
  // do banco a cada request pelo authenticate.
  return jwt.sign(
    { sub: user.id, clinicId: user.clinicId, role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

/**
 * Cria a clínica e o usuário OWNER em uma única transação — o onboarding
 * inicial da plataforma. Demais usuários são criados pelo OWNER em /users.
 */
async function registerClinic({ clinicName, ownerName, email, password }) {
  const passwordHash = await bcrypt.hash(password, 10);

  const { clinic, owner } = await prisma.$transaction(async (tx) => {
    const clinic = await tx.clinic.create({ data: { name: clinicName } });
    const owner = await tx.user.create({
      data: {
        clinicId: clinic.id,
        name: ownerName,
        email: email.toLowerCase(),
        passwordHash,
        role: 'OWNER',
      },
    });
    return { clinic, owner };
  });

  return {
    token: signToken(owner),
    clinic: { id: clinic.id, name: clinic.name },
    user: publicUser(owner),
  };
}

async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });

  // Mesma mensagem para e-mail inexistente e senha errada — não revelar
  // quais e-mails estão cadastrados
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw AppError.unauthorized('Credenciais inválidas');
  }
  if (!user.active) {
    throw AppError.unauthorized('Usuário desativado');
  }

  return { token: signToken(user), user: publicUser(user) };
}

async function me(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { clinic: { select: { id: true, name: true } } },
  });
  if (!user) throw AppError.notFound('Usuário não encontrado');
  return { ...publicUser(user), clinic: user.clinic };
}

function publicUser(user) {
  return {
    id: user.id,
    clinicId: user.clinicId,
    name: user.name,
    email: user.email,
    role: user.role,
    specialty: user.specialty,
  };
}

module.exports = { registerClinic, login, me };
