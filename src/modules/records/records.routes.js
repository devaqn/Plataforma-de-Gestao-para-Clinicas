const { Router } = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const { createRecordSchema, updateRecordSchema, listRecordsQuerySchema } = require('./records.schemas');
const controller = require('./records.controller');

const router = Router();

router.use(authenticate);

// Barreira dura: RECEPTIONIST nunca entra no módulo de prontuários.
// Só OWNER e PROFESSIONAL passam; o service ainda restringe o profissional
// aos próprios registros.
router.use(authorize('OWNER', 'PROFESSIONAL'));

router.get('/', validate(listRecordsQuerySchema, 'query'), controller.list);
router.get('/:id', controller.getById);
router.post('/', validate(createRecordSchema), controller.create);
router.put('/:id', validate(updateRecordSchema), controller.update);

module.exports = router;
