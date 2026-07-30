const paymentsService = require('./payments.service');

async function getByAppointment(req, res) {
  const payment = await paymentsService.getByAppointment(req.user, req.params.appointmentId);
  res.json(payment);
}

async function settle(req, res) {
  const payment = await paymentsService.settle(
    req.user, req.params.appointmentId, req.validated.body
  );
  res.json(payment);
}

module.exports = { getByAppointment, settle };
