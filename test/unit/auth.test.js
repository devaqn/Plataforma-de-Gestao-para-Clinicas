const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const authService = require('../../src/modules/auth/auth.service');
const usersRepository = require('../../src/modules/users/users.repository');
const authenticate = require('../../src/middlewares/authenticate');
const env = require('../../src/config/env');

function fakeReq(token) {
  return { headers: { authorization: token ? `Bearer ${token}` : '' } };
}

function assertStatusCode(expected) {
  return (err) => { assert.equal(err.statusCode, expected); return true; };
}

test('signToken — payload inclui tokenVersion do usuário', () => {
  const token = authService.signToken({ id: 'u1', clinicId: 'c1', role: 'OWNER', tokenVersion: 3 });
  const decoded = jwt.decode(token);
  assert.equal(decoded.sub, 'u1');
  assert.equal(decoded.clinicId, 'c1');
  assert.equal(decoded.role, 'OWNER');
  assert.equal(decoded.tokenVersion, 3);
});

test('logout — incrementa tokenVersion do próprio usuário, na própria clínica', async (t) => {
  const update = t.mock.method(usersRepository, 'update', async () => {});

  await authService.logout({ id: 'u1', clinicId: 'c1' });

  assert.equal(update.mock.callCount(), 1);
  const [clinicId, id, data] = update.mock.calls[0].arguments;
  assert.equal(clinicId, 'c1');
  assert.equal(id, 'u1');
  assert.deepEqual(data, { tokenVersion: { increment: 1 } });
});

test('authenticate — token com tokenVersion desatualizada (logout já feito) é rejeitado', async (t) => {
  t.mock.method(usersRepository, 'findByIdForAuth', async () => ({
    id: 'u1', clinicId: 'c1', role: 'OWNER', name: 'Ana', active: true, tokenVersion: 2,
  }));
  // Token emitido quando a versão ainda era 1 — usuário deu logout depois (foi pra 2)
  const token = jwt.sign({ sub: 'u1', clinicId: 'c1', role: 'OWNER', tokenVersion: 1 }, env.jwtSecret);

  await assert.rejects(() => authenticate(fakeReq(token), {}, () => {}), assertStatusCode(401));
});

test('authenticate — token com tokenVersion em dia passa e popula req.user', async (t) => {
  t.mock.method(usersRepository, 'findByIdForAuth', async () => ({
    id: 'u1', clinicId: 'c1', role: 'OWNER', name: 'Ana', active: true, tokenVersion: 2,
  }));
  const token = jwt.sign({ sub: 'u1', clinicId: 'c1', role: 'OWNER', tokenVersion: 2 }, env.jwtSecret);
  const req = fakeReq(token);

  let nextCalled = false;
  await authenticate(req, {}, () => { nextCalled = true; });

  assert.ok(nextCalled);
  assert.equal(req.user.id, 'u1');
  assert.equal(req.user.clinicId, 'c1');
});

test('authenticate — token pré-existente sem tokenVersion no payload é tratado como desatualizado', async (t) => {
  // Simula um token emitido ANTES desta feature existir (payload sem o campo).
  // Comportamento esperado: força novo login, não trata como bypass.
  t.mock.method(usersRepository, 'findByIdForAuth', async () => ({
    id: 'u1', clinicId: 'c1', role: 'OWNER', name: 'Ana', active: true, tokenVersion: 0,
  }));
  const token = jwt.sign({ sub: 'u1', clinicId: 'c1', role: 'OWNER' }, env.jwtSecret); // sem tokenVersion

  await assert.rejects(() => authenticate(fakeReq(token), {}, () => {}), assertStatusCode(401));
});

test('authenticate — usuário desativado é rejeitado mesmo com tokenVersion correta', async (t) => {
  t.mock.method(usersRepository, 'findByIdForAuth', async () => ({
    id: 'u1', clinicId: 'c1', role: 'OWNER', name: 'Ana', active: false, tokenVersion: 0,
  }));
  const token = jwt.sign({ sub: 'u1', clinicId: 'c1', role: 'OWNER', tokenVersion: 0 }, env.jwtSecret);

  await assert.rejects(() => authenticate(fakeReq(token), {}, () => {}), assertStatusCode(401));
});

test('authenticate — sem header Authorization: 401 sem consultar o banco', async (t) => {
  const findByIdForAuth = t.mock.method(usersRepository, 'findByIdForAuth', async () => null);

  await assert.rejects(() => authenticate(fakeReq(null), {}, () => {}), assertStatusCode(401));
  assert.equal(findByIdForAuth.mock.callCount(), 0);
});
