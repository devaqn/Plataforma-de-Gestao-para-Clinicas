const { Router } = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const { createUserSchema, updateUserSchema, listUsersQuerySchema } = require('./users.schemas');
const controller = require('./users.controller');

const router = Router();

router.use(authenticate);

// Listagem liberada para todos os roles: a recepção precisa da lista de
// profissionais para agendar. Campos sensíveis são filtrados no service.
router.get('/', validate(listUsersQuerySchema, 'query'), controller.list);
router.get('/:id', controller.getById);

// Somente o OWNER gerencia a equipe
router.post('/', authorize('OWNER'), validate(createUserSchema), controller.create);
router.patch('/:id', authorize('OWNER'), validate(updateUserSchema), controller.update);

module.exports = router;
