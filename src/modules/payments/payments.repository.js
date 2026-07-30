const prisma = require('../../lib/prisma');

// Payment não tem clinicId direto: escopo de tenant vem pela relação com
// Appointment.clinicId.
function findByAppointment(clinicId, appointmentId) {
  return prisma.payment.findFirst({
    where: { appointmentId, appointment: { clinicId } },
    include: {
      appointment: {
        select: {
          id: true,
          datetime: true,
          professional: { select: { id: true, name: true } },
          patient: { select: { id: true, name: true } },
        },
      },
    },
  });
}

function update(id, data) {
  return prisma.payment.update({ where: { id }, data });
}

module.exports = { findByAppointment, update };
