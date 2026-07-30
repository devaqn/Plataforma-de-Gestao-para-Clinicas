const { Router } = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const { monthlyReportQuerySchema } = require('./reports.schemas');
const controller = require('./reports.controller');

const router = Router();

router.use(authenticate);

// Financeiro consolidado é exclusivo do OWNER
router.get(
  '/monthly',
  authorize('OWNER'),
  validate(monthlyReportQuerySchema, 'query'),
  controller.monthly
);

module.exports = router;
