const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const env = require('./config/env');
const { notFound, errorHandler } = require('./middlewares/errorHandler');
const { authLimiter } = require('./middlewares/rateLimit');

const authRoutes = require('./modules/auth/auth.routes');
const usersRoutes = require('./modules/users/users.routes');
const patientsRoutes = require('./modules/patients/patients.routes');
const appointmentsRoutes = require('./modules/appointments/appointments.routes');
const recordsRoutes = require('./modules/records/records.routes');
const paymentsRoutes = require('./modules/payments/payments.routes');
const reportsRoutes = require('./modules/reports/reports.routes');
const dashboardRoutes = require('./modules/dashboard/dashboard.routes');

const app = express();

app.use(helmet());
app.use(
  cors({
    // Sem CORS_ORIGIN configurado, nenhuma origem de browser é liberada
    // (fail-closed). Requisições sem Origin (curl, server-to-server) passam.
    origin: env.corsOrigins.length > 0 ? env.corsOrigins : false,
  })
);
app.use(express.json());

app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Cada módulo monta seu próprio router; autenticação e autorização ficam
// dentro de cada um (não há um "gate" global além do /health e /auth).
// authLimiter mitiga força bruta de senha nas rotas de login/registro.
app.use('/auth', authLimiter, authRoutes);
app.use('/users', usersRoutes);
app.use('/patients', patientsRoutes);
app.use('/appointments', appointmentsRoutes);
app.use('/records', recordsRoutes);
app.use('/payments', paymentsRoutes);
app.use('/reports', reportsRoutes);
app.use('/dashboard', dashboardRoutes);

// 404 + tratador central de erros (sempre por último)
app.use(notFound);
app.use(errorHandler);

module.exports = app;
