const { Router } = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const { createPatientSchema, updatePatientSchema, listPatientsQuerySchema } = require('./patients.schemas');
const controller = require('./patients.controller');

const router = Router();

router.use(authenticate);

// Leitura para todos: o profissional precisa dos dados básicos do paciente
// que vai atender (o prontuário tem controle próprio no módulo records)
router.get('/', validate(listPatientsQuerySchema, 'query'), controller.list);
router.get('/:id', controller.getById);

// Cadastro e edição: recepção e owner
router.post('/', authorize('OWNER', 'RECEPTIONIST'), validate(createPatientSchema), controller.create);
router.put('/:id', authorize('OWNER', 'RECEPTIONIST'), validate(updatePatientSchema), controller.update);

// Exclusão: só o owner (e bloqueada se houver histórico)
router.delete('/:id', authorize('OWNER'), controller.remove);

module.exports = router;
