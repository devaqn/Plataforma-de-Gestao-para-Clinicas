const { test } = require('node:test');
const assert = require('node:assert/strict');

const usersService = require('../../src/modules/users/users.service');
const usersRepository = require('../../src/modules/users/users.repository');
const { owner, receptionist, professional, otherProfessional } = require('../helpers/fixtures');

function assertStatusCode(expected) {
  return (err) => {
    assert.equal(err.statusCode, expected);
    return true;
  };
}

const professionalWithCommission = {
  id: professional.id,
  clinicId: professional.clinicId,
  role: 'PROFESSIONAL',
  name: 'Dra. Carla',
  email: 'carla@clinica.dev',
  passwordHash: 'hash-secreto',
  specialty: 'Fisioterapia',
  commissionPercent: 50,
  active: true,
};

test('users.service.sanitize — commissionPercent e passwordHash', async (t) => {
  await t.test('recepção não vê a comissão de um profissional', () => {
    const result = usersService.sanitize(professionalWithCommission, receptionist);
    assert.equal('commissionPercent' in result, false);
  });

  await t.test('owner vê a comissão', () => {
    const result = usersService.sanitize(professionalWithCommission, owner);
    assert.equal(result.commissionPercent, 50);
  });

  await t.test('o próprio profissional vê a própria comissão', () => {
    const result = usersService.sanitize(professionalWithCommission, professional);
    assert.equal(result.commissionPercent, 50);
  });

  await t.test('outro profissional não vê a comissão do colega', () => {
    const result = usersService.sanitize(professionalWithCommission, otherProfessional);
    assert.equal('commissionPercent' in result, false);
  });

  await t.test('passwordHash nunca aparece, nem pro owner', () => {
    const result = usersService.sanitize(professionalWithCommission, owner);
    assert.equal('passwordHash' in result, false);
  });
});

test('users.service.getById — só owner vê outros usuários', async (t) => {
  await t.test('recepção pedindo o próprio id: ok', async (t) => {
    t.mock.method(usersRepository, 'findById', async () => ({ ...receptionist, passwordHash: 'x' }));
    const result = await usersService.getById(receptionist, receptionist.id);
    assert.equal(result.id, receptionist.id);
  });

  await t.test('recepção pedindo o id de outra pessoa: 403', async () => {
    await assert.rejects(() => usersService.getById(receptionist, professional.id), assertStatusCode(403));
  });

  await t.test('owner pedindo o id de qualquer um: ok', async (t) => {
    t.mock.method(usersRepository, 'findById', async () => ({ ...professionalWithCommission }));
    const result = await usersService.getById(owner, professional.id);
    assert.equal(result.id, professional.id);
  });
});

test('users.service.create — specialty/commissionPercent exclusivos de PROFESSIONAL', async (t) => {
  await t.test('RECEPTIONIST com commissionPercent: 400', async () => {
    await assert.rejects(
      () => usersService.create(owner, {
        name: 'X', email: 'x@x.com', password: 'senha1234', role: 'RECEPTIONIST', commissionPercent: 10,
      }),
      assertStatusCode(400)
    );
  });

  await t.test('PROFESSIONAL com commissionPercent: aceito', async (t) => {
    t.mock.method(usersRepository, 'create', async (clinicId, data) => ({ id: 'new-user', ...data }));
    const result = await usersService.create(owner, {
      name: 'Novo', email: 'novo@x.com', password: 'senha1234', role: 'PROFESSIONAL', commissionPercent: 30,
    });
    assert.equal(result.commissionPercent, 30);
  });
});

test('users.service.update — regras de negócio', async (t) => {
  await t.test('não é possível desativar o OWNER', async (t) => {
    t.mock.method(usersRepository, 'findById', async () => ({ ...owner, passwordHash: 'x' }));
    await assert.rejects(
      () => usersService.update(owner, owner.id, { active: false }),
      assertStatusCode(400)
    );
  });

  await t.test('não é possível dar specialty a um RECEPTIONIST', async (t) => {
    t.mock.method(usersRepository, 'findById', async () => ({ ...receptionist, passwordHash: 'x' }));
    await assert.rejects(
      () => usersService.update(owner, receptionist.id, { specialty: 'Odontologia' }),
      assertStatusCode(400)
    );
  });

  await t.test('usuário inexistente: 404', async (t) => {
    t.mock.method(usersRepository, 'findById', async () => null);
    await assert.rejects(
      () => usersService.update(owner, 'nope', { name: 'X' }),
      assertStatusCode(404)
    );
  });
});
