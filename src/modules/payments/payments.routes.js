const { Router } = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const { settlePaymentSchema } = require('./payments.schemas');
const controller = require('./payments.controller');

const router = Router();

router.use(authenticate);

// Consulta e quitação de pagamento/repasse são financeiro — só OWNER
router.use(authorize('OWNER'));

router.get('/:appointmentId', controller.getByAppointment);
router.patch('/:appointmentId/settle', validate(settlePaymentSchema), controller.settle);

module.exports = router;
