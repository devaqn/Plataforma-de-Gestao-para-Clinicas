const { Router } = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const {
  createAppointmentSchema,
  updateAppointmentSchema,
  updateStatusSchema,
  listAppointmentsQuerySchema,
} = require('./appointments.schemas');
const controller = require('./appointments.controller');

const router = Router();

router.use(authenticate);

// Listagem: todos os roles — o service restringe PROFESSIONAL à própria agenda
router.get('/', validate(listAppointmentsQuerySchema, 'query'), controller.list);
router.get('/:id', controller.getById);

// Marcar e remarcar: owner e recepção
router.post('/', authorize('OWNER', 'RECEPTIONIST'), validate(createAppointmentSchema), controller.create);
router.patch('/:id', authorize('OWNER', 'RECEPTIONIST'), validate(updateAppointmentSchema), controller.update);

// Status: todos os roles chegam aqui; a matriz role x status fica no service
// (ex: recepção não marca COMPLETED, profissional só na própria agenda)
router.patch('/:id/status', validate(updateStatusSchema), controller.setStatus);

module.exports = router;
