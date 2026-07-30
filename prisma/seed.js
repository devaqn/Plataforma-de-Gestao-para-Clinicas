const bcrypt = require('bcryptjs');
const { PrismaClient, Prisma } = require('@prisma/client');

const prisma = new PrismaClient();

// Senha única para todos os usuários de teste
const PASSWORD = 'senha123';

/**
 * Trava de segurança: este script apaga TODAS as tabelas antes de semear.
 * NODE_ENV=production nunca deve rodar isso — só um --force explícito
 * (uso deliberado, ex: ambiente de staging que roda em modo "production")
 * derruba a trava.
 */
function assertSafeToRun() {
  const isProduction = process.env.NODE_ENV === 'production';
  const forced = process.argv.includes('--force');
  if (isProduction && !forced) {
    console.error(
      'Recusando rodar: NODE_ENV=production e o seed APAGA todos os dados.\n' +
      'Se isso é intencional (ex: staging), rode com --force.'
    );
    process.exit(1);
  }
}

async function main() {
  assertSafeToRun();

  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  // Limpa em ordem que respeita as FKs (idempotência do seed em dev)
  await prisma.payment.deleteMany();
  await prisma.medicalRecord.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.patient.deleteMany();
  await prisma.user.deleteMany();
  await prisma.clinic.deleteMany();

  const clinic = await prisma.clinic.create({ data: { name: 'Clínica Vida' } });

  const owner = await prisma.user.create({
    data: {
      clinicId: clinic.id,
      name: 'Ana (Dona)',
      email: 'owner@clinica.dev',
      passwordHash,
      role: 'OWNER',
    },
  });

  const reception = await prisma.user.create({
    data: {
      clinicId: clinic.id,
      name: 'Bruno (Recepção)',
      email: 'recepcao@clinica.dev',
      passwordHash,
      role: 'RECEPTIONIST',
    },
  });

  const fisio = await prisma.user.create({
    data: {
      clinicId: clinic.id,
      name: 'Dra. Carla',
      email: 'carla@clinica.dev',
      passwordHash,
      role: 'PROFESSIONAL',
      specialty: 'Fisioterapia',
      commissionPercent: new Prisma.Decimal(50), // 50%
    },
  });

  const dentista = await prisma.user.create({
    data: {
      clinicId: clinic.id,
      name: 'Dr. Diego',
      email: 'diego@clinica.dev',
      passwordHash,
      role: 'PROFESSIONAL',
      specialty: 'Odontologia',
      commissionPercent: new Prisma.Decimal(40), // 40%
    },
  });

  const [joao, maria] = await Promise.all([
    prisma.patient.create({
      data: { clinicId: clinic.id, name: 'João Souza', phone: '5511999990001' },
    }),
    prisma.patient.create({
      data: { clinicId: clinic.id, name: 'Maria Lima', phone: '5511999990002' },
    }),
  ]);

  // Uma consulta amanhã (~24h) para exercitar o job de lembrete
  const amanha = new Date();
  amanha.setDate(amanha.getDate() + 1);
  amanha.setHours(10, 0, 0, 0);

  await prisma.appointment.create({
    data: {
      clinicId: clinic.id,
      professionalId: fisio.id,
      patientId: joao.id,
      datetime: amanha,
      paymentType: 'PARTICULAR',
      value: new Prisma.Decimal(200),
    },
  });

  // Uma consulta já concluída este mês, com Payment, para o relatório
  const ontem = new Date();
  ontem.setDate(ontem.getDate() - 1);
  ontem.setHours(14, 0, 0, 0);

  const concluida = await prisma.appointment.create({
    data: {
      clinicId: clinic.id,
      professionalId: dentista.id,
      patientId: maria.id,
      datetime: ontem,
      status: 'COMPLETED',
      paymentType: 'PARTICULAR',
      value: new Prisma.Decimal(300),
    },
  });

  // Payment correspondente: 40% de repasse -> 120 profissional / 180 clínica
  await prisma.payment.create({
    data: {
      appointmentId: concluida.id,
      amount: new Prisma.Decimal(300),
      professionalShare: new Prisma.Decimal(120),
      clinicShare: new Prisma.Decimal(180),
      commissionPercentApplied: new Prisma.Decimal(40),
    },
  });

  console.log('Seed concluído.');
  console.log('----------------------------------------');
  console.log('Login de todos:  senha =', PASSWORD);
  console.log('OWNER       ->', owner.email);
  console.log('RECEPTION   ->', reception.email);
  console.log('PROFESSIONAL->', fisio.email, '/', dentista.email);
  console.log('----------------------------------------');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
