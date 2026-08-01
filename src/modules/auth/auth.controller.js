const authService = require('./auth.service');

async function registerClinic(req, res) {
  const result = await authService.registerClinic(req.validated.body);
  res.status(201).json(result);
}

async function login(req, res) {
  const result = await authService.login(req.validated.body);
  res.json(result);
}

async function logout(req, res) {
  await authService.logout(req.user);
  res.status(204).end();
}

async function me(req, res) {
  const result = await authService.me(req.user.id);
  res.json(result);
}

module.exports = { registerClinic, login, logout, me };
