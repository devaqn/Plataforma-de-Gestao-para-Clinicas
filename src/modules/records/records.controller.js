const recordsService = require('./records.service');

async function list(req, res) {
  const records = await recordsService.list(req.user, req.validated.query);
  res.json(records);
}

async function getById(req, res) {
  const record = await recordsService.getById(req.user, req.params.id);
  res.json(record);
}

async function create(req, res) {
  const record = await recordsService.create(req.user, req.validated.body);
  res.status(201).json(record);
}

async function update(req, res) {
  const record = await recordsService.update(req.user, req.params.id, req.validated.body);
  res.json(record);
}

module.exports = { list, getById, create, update };
