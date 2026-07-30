const dashboardService = require('./dashboard.service');

async function overview(req, res) {
  const data = await dashboardService.overview(req.user);
  res.json(data);
}

module.exports = { overview };
