const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./config/env');

const authRoutes = require('./routes/auth');
const positionRoutes = require('./routes/positions');
const applicationRoutes = require('./routes/applications');
const taskRoutes = require('./routes/tasks');
const interviewRoutes = require('./routes/interviews');

const app = express();
app.set('trust proxy', 1);

// ── CORS — supports comma-separated origins or '*' ──
const allowedOrigins = config.FRONTEND_URL.includes(',')
  ? config.FRONTEND_URL.split(',').map(o => o.trim())
  : [config.FRONTEND_URL];
const extraAllowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'https://frontend-production-b592.up.railway.app',
];
const trustedOrigins = [...new Set([...allowedOrigins, ...extraAllowedOrigins])];

app.use(cors({
  origin: (origin, cb) => {
    // Allow requests with no origin (mobile apps, curl, health checks)
    if (!origin) return cb(null, true);
    if (config.FRONTEND_URL === '*') return cb(null, true);
    // Allow any Railway subdomain
    if (origin.endsWith('.up.railway.app')) return cb(null, true);
    if (trustedOrigins.includes(origin)) return cb(null, true);
    console.warn(`[CORS] Blocked origin: ${origin}`);
    cb(null, false);
  },
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// ── Health check ──
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), uptime: process.uptime() });
});

// ── Routes ──
app.use('/api/auth', authRoutes);
app.use('/api/positions', positionRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/interviews', interviewRoutes);

// ── Error handler ──
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ── Prevent crashes from unhandled rejections ──
process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION:', err);
});
process.on('unhandledRejection', (err) => {
  console.error('UNHANDLED REJECTION:', err);
});

// ── Start ──
const server = app.listen(config.PORT, '0.0.0.0', () => {
  console.log(`
  ╔═════════════════════════════════════════════════╗
  ║   🚀 StringMetaverse Careers API on port ${config.PORT}    ║
  ║   📊 Health: http://localhost:${config.PORT}/api/health     ║
  ╚═════════════════════════════════════════════════╝
  `);

  // Start background cron jobs
  const { startCronJobs } = require('./services/cron');
  startCronJobs();
});

// ── Graceful shutdown (Docker / deployment) ──
process.on('SIGTERM', () => {
  console.log('SIGTERM received — shutting down gracefully');
  server.close(() => process.exit(0));
});
