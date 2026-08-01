const { Router } = require('express');
const validate = require('../../middlewares/validate');
const authenticate = require('../../middlewares/authenticate');
const { registerClinicSchema, loginSchema } = require('./auth.schemas');
const controller = require('./auth.controller');

const router = Router();

// Onboarding: cria clínica + owner (rota pública)
router.post('/register-clinic', validate(registerClinicSchema), controller.registerClinic);
router.post('/login', validate(loginSchema), controller.login);
router.get('/me', authenticate, controller.me);
// Invalida todos os tokens ativos do usuário (todos os dispositivos — ver auth.service.js:logout)
router.post('/logout', authenticate, controller.logout);

module.exports = router;
