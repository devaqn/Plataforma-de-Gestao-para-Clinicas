const patientsService = require('./patients.service');

async function list(req, res) {
  const patients = await patientsService.list(req.user, req.validated.query);
  res.json(patients);
}

async function getById(req, res) {
  const patient = await patientsService.getById(req.user, req.params.id);
  res.json(patient);
}

async function create(req, res) {
  const patient = await patientsService.create(req.user, req.validated.body);
  res.status(201).json(patient);
}

async function update(req, res) {
  const patient = await patientsService.update(req.user, req.params.id, req.validated.body);
  res.json(patient);
}

async function remove(req, res) {
  await patientsService.remove(req.user, req.params.id);
  res.status(204).end();
}

module.exports = { list, getById, create, update, remove };
