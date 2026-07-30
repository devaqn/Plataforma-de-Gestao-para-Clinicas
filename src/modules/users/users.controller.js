const usersService = require('./users.service');

async function list(req, res) {
  const users = await usersService.list(req.user, req.validated.query);
  res.json(users);
}

async function getById(req, res) {
  const user = await usersService.getById(req.user, req.params.id);
  res.json(user);
}

async function create(req, res) {
  const user = await usersService.create(req.user, req.validated.body);
  res.status(201).json(user);
}

async function update(req, res) {
  const user = await usersService.update(req.user, req.params.id, req.validated.body);
  res.json(user);
}

module.exports = { list, getById, create, update };
