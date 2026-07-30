const reportsService = require('./reports.service');

async function monthly(req, res) {
  const report = await reportsService.monthly(req.user, req.validated.query);
  res.json(report);
}

module.exports = { monthly };
