const appointmentsService = require('./appointments.service');

async function list(req, res) {
  const appointments = await appointmentsService.list(req.user, req.validated.query);
  res.json(appointments);
}

async function getById(req, res) {
  const appointment = await appointmentsService.getById(req.user, req.params.id);
  res.json(appointment);
}

async function create(req, res) {
  const appointment = await appointmentsService.create(req.user, req.validated.body);
  res.status(201).json(appointment);
}

async function update(req, res) {
  const appointment = await appointmentsService.update(req.user, req.params.id, req.validated.body);
  res.json(appointment);
}

async function setStatus(req, res) {
  const appointment = await appointmentsService.setStatus(
    req.user, req.params.id, req.validated.body.status
  );
  res.json(appointment);
}

module.exports = { list, getById, create, update, setStatus };
