const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const { JWT_SECRET } = require('../config/env');
const { authenticate } = require('../middleware/auth');
const { sendWelcomeEmail, sendOtpEmail } = require('../services/email');

const router = express.Router();
const prisma = new PrismaClient();

const OTP_TTL_MS = 10 * 60 * 1000;
const registerOtpStore = new Map();
const resetOtpStore = new Map();

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function generateOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function signUser(user) {
  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
  return { token, user: { id: user.id, name: user.name, email: user.email, role: user.role } };
}

function validatePassword(password) {
  return typeof password === 'string' && password.length >= 6;
}

function consumeValidOtp(store, email, otp) {
  const entry = store.get(email);
  if (!entry) return { ok: false, error: 'OTP not requested. Please request a new OTP.' };
  if (Date.now() > entry.expiresAt) {
    store.delete(email);
    return { ok: false, error: 'OTP expired. Please request a new OTP.' };
  }
  if (entry.otp !== String(otp || '').trim()) return { ok: false, error: 'Invalid OTP' };
  store.delete(email);
  return { ok: true, entry };
}

// POST /api/auth/send-register-otp
router.post('/send-register-otp', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const name = String(req.body.name || '').trim();
    const password = req.body.password;
    const role = req.body.role === 'ADMIN' ? 'ADMIN' : 'STUDENT';
    const adminCode = String(req.body.adminCode || '').trim();

    if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });
    if (!validatePassword(password)) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    if (role === 'ADMIN') {
      const ADMIN_CODE = process.env.ADMIN_CODE || 'STRINGMETA2024';
      if (!adminCode || adminCode !== ADMIN_CODE) {
        return res.status(403).json({ error: 'Invalid admin registration code' });
      }
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(400).json({ error: 'Email already registered' });

    const otp = generateOtp();
    registerOtpStore.set(email, {
      email,
      name: name || email.split('@')[0],
      password,
      role,
      expiresAt: Date.now() + OTP_TTL_MS,
      otp,
    });

    await sendOtpEmail(email, otp, 'Verify your registration');
    res.json({ message: 'OTP sent to your email. It expires in 10 minutes.' });
  } catch (err) {
    console.error('send-register-otp error:', err);
    res.status(500).json({ error: 'Failed to send OTP' });
  }
});

// POST /api/auth/verify-register-otp
router.post('/verify-register-otp', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const otp = req.body.otp;
    if (!email || !otp) return res.status(400).json({ error: 'Email and OTP are required' });

    const check = consumeValidOtp(registerOtpStore, email, otp);
    if (!check.ok) return res.status(400).json({ error: check.error });

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(400).json({ error: 'Email already registered' });

    const hashedPassword = await bcrypt.hash(check.entry.password, 10);
    const user = await prisma.user.create({
      data: {
        email,
        name: check.entry.name,
        password: hashedPassword,
        role: check.entry.role,
      },
    });

    sendWelcomeEmail(user.email, user.name).catch((e) => console.error('Welcome email error:', e));
    res.status(201).json(signUser(user));
  } catch (err) {
    console.error('verify-register-otp error:', err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// Backward compatible register (without OTP)
router.post('/register', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { name, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(400).json({ error: 'Email already registered' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { email, name: name || email.split('@')[0], password: hashedPassword, role: 'STUDENT' },
    });

    sendWelcomeEmail(user.email, user.name).catch((e) => console.error('Welcome email error:', e));
    res.status(201).json(signUser(user));
  } catch (err) {
    console.error('register error:', err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// Backward compatible admin register (without OTP)
router.post('/register-admin', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { name, password } = req.body;
    const adminCode = String(req.body.adminCode || '').trim();
    if (!email || !password || !adminCode) return res.status(400).json({ error: 'All fields required' });

    const ADMIN_CODE = process.env.ADMIN_CODE || 'STRINGMETA2024';
    if (adminCode !== ADMIN_CODE) return res.status(403).json({ error: 'Invalid admin registration code' });

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(400).json({ error: 'Email already registered' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { email, name: name || email.split('@')[0], password: hashedPassword, role: 'ADMIN' },
    });

    res.status(201).json(signUser(user));
  } catch (err) {
    console.error('register-admin error:', err);
    res.status(500).json({ error: 'Admin registration failed' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.status(401).json({ error: 'Invalid email or password' });

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).json({ error: 'Invalid email or password' });

    res.json(signUser(user));
  } catch (err) {
    console.error('login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// POST /api/auth/forgot-password/request-otp
router.post('/forgot-password/request-otp', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    if (!email) return res.status(400).json({ error: 'Email is required' });

    const user = await prisma.user.findUnique({ where: { email } });
    // Generic response to avoid account enumeration.
    if (!user) return res.json({ message: 'If the email exists, OTP has been sent.' });

    const otp = generateOtp();
    resetOtpStore.set(email, {
      otp,
      userId: user.id,
      expiresAt: Date.now() + OTP_TTL_MS,
    });
    await sendOtpEmail(email, otp, 'Reset your password');
    res.json({ message: 'If the email exists, OTP has been sent.' });
  } catch (err) {
    console.error('forgot-password/request-otp error:', err);
    res.status(500).json({ error: 'Failed to send OTP' });
  }
});

// POST /api/auth/forgot-password/reset
router.post('/forgot-password/reset', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const otp = req.body.otp;
    const newPassword = req.body.newPassword;
    if (!email || !otp || !newPassword) {
      return res.status(400).json({ error: 'Email, OTP, and new password are required' });
    }
    if (!validatePassword(newPassword)) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const check = consumeValidOtp(resetOtpStore, email, otp);
    if (!check.ok) return res.status(400).json({ error: check.error });

    const hashed = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: check.entry.userId },
      data: { password: hashed },
    });

    res.json({ message: 'Password reset successful. Please log in.' });
  } catch (err) {
    console.error('forgot-password/reset error:', err);
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

module.exports = router;
