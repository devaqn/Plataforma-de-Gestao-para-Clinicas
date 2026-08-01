const { test } = require('node:test');
const assert = require('node:assert/strict');

const { toSkipTake, buildMeta, MAX_PAGE_SIZE } = require('../../src/lib/pagination');
const patientsService = require('../../src/modules/patients/patients.service');
const patientsRepository = require('../../src/modules/patients/patients.repository');
const appointmentsService = require('../../src/modules/appointments/appointments.service');
const dashboardService = require('../../src/modules/dashboard/dashboard.service');
const reportsService = require('../../src/modules/reports/reports.service');
const { owner } = require('../helpers/fixtures');

test('toSkipTake — converte page/pageSize em skip/take', () => {
  assert.deepEqual(toSkipTake({ page: 1, pageSize: 20 }), { skip: 0, take: 20 });
  assert.deepEqual(toSkipTake({ page: 3, pageSize: 10 }), { skip: 20, take: 10 });
  assert.deepEqual(toSkipTake({ page: 2, pageSize: 1 }), { skip: 1, take: 1 });
});

test('buildMeta — totalPages nunca fica abaixo de 1, mesmo com total=0', () => {
  assert.deepEqual(buildMeta({ page: 1, pageSize: 20, total: 0 }), {
    page: 1, pageSize: 20, total: 0, totalPages: 1,
  });
});

test('buildMeta — divisão exata', () => {
  assert.equal(buildMeta({ page: 1, pageSize: 20, total: 40 }).totalPages, 2);
});

test('buildMeta — com resto arredonda pra cima', () => {
  assert.equal(buildMeta({ page: 1, pageSize: 20, total: 41 }).totalPages, 3);
});

test('patients.service.list — page/pageSize customizados chegam ao repository como skip/take', async (t) => {
  const findMany = t.mock.method(patientsRepository, 'findMany', async () => []);
  const count = t.mock.method(patientsRepository, 'count', async () => 45);

  const result = await patientsService.list(owner, { page: 2, pageSize: 10 });

  const [, args] = findMany.mock.calls[0].arguments;
  assert.equal(args.skip, 10); // (page 2 - 1) * pageSize 10
  assert.equal(args.take, 10);
  assert.equal(count.mock.callCount(), 1);
  assert.deepEqual(result.pagination, { page: 2, pageSize: 10, total: 45, totalPages: 5 });
});

test('patients.service.list — default é page=1, pageSize=20 quando omitido', async (t) => {
  const findMany = t.mock.method(patientsRepository, 'findMany', async () => []);
  t.mock.method(patientsRepository, 'count', async () => 0);

  await patientsService.list(owner, {});

  const [, args] = findMany.mock.calls[0].arguments;
  assert.equal(args.skip, 0);
  assert.equal(args.take, 20);
});

test('dashboard.service.overview — pede pageSize máximo pra agenda do dia (não trunca em 20)', async (t) => {
  const list = t.mock.method(appointmentsService, 'list', async (requester, query) => {
    assert.equal(query.pageSize, MAX_PAGE_SIZE, 'dashboard não pode deixar a agenda do dia truncar no default');
    return { data: [], pagination: { page: 1, pageSize: MAX_PAGE_SIZE, total: 0, totalPages: 1 } };
  });
  t.mock.method(reportsService, 'monthly', async () => ({}));

  await dashboardService.overview(owner);

  assert.equal(list.mock.callCount(), 1);
});
