const { Router } = require('express');
const authenticate = require('../../middlewares/authenticate');
const controller = require('./dashboard.controller');

const router = Router();

router.use(authenticate);

// Todos os papéis acessam; o service decide o conteúdo conforme o role
router.get('/', controller.overview);

module.exports = router;
