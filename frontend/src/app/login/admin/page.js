'use client';
import { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import api, { setToken, setUser } from '@/lib/api';
import Icon from '@/components/Icon';

export default function AdminLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [adminCode, setAdminCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtpSent, setForgotOtpSent] = useState(false);
  const [forgotOtp, setForgotOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const getSafeNextPath = () => {
    if (typeof window === 'undefined') return '/admin/dashboard';
    const nextPath = new URLSearchParams(window.location.search).get('redirect');
    if (nextPath && (nextPath.startsWith('/login') || nextPath.startsWith('/sign-in'))) return '/admin/dashboard';
    return nextPath && nextPath.startsWith('/') ? nextPath : '/admin/dashboard';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      let data;
      if (mode === 'register') {
        data = await api.registerAdmin(email, name, password, adminCode);
        setSuccess('Admin registration successful! Logging you in...');
      } else {
        data = await api.login(email, password);
        if (data.user.role !== 'ADMIN') {
          setError('This account does not have admin access.');
          setLoading(false);
          return;
        }
        setSuccess('Login successful! Redirecting...');
      }

      setToken(data.token);
      setUser(data.user);
      setTimeout(() => router.push(getSafeNextPath()), 1000);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  const handleForgotRequest = async () => {
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      await api.requestPasswordResetOtp(forgotEmail);
      setForgotOtpSent(true);
      setSuccess('If email exists, OTP has been sent.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotReset = async () => {
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      await api.resetPasswordWithOtp(forgotEmail, forgotOtp, newPassword);
      setSuccess('Password reset successful. Please login.');
      setShowForgot(false);
      setForgotOtpSent(false);
      setForgotOtp('');
      setNewPassword('');
      setMode('login');
      setEmail(forgotEmail);
      setPassword('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card animate-fade">
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'var(--accent-soft)', padding: '6px 16px', borderRadius: 20, marginBottom: 20 }}>
          <Icon name="shield" size={14} />
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)' }}>Admin Portal</span>
        </div>
        <Image src="/logo.png" alt="HireMate" width={56} height={56} style={{ borderRadius: 10, marginBottom: 12, boxShadow: '0 0 25px rgba(34, 197, 94, 0.3)' }} />
        <h1>HireMate</h1>
        <p style={{ color: '#9ca3af', fontSize: 14, marginTop: 4 }}>AI-Powered Hiring Platform</p>
        <p className="subtitle">{mode === 'login' ? 'Admin Login' : 'Admin Registration'}</p>

        {error && <div style={{ background: 'var(--danger-soft)', color: 'var(--danger)', padding: '10px 16px', borderRadius: 8, marginBottom: 20, fontSize: 13, fontWeight: 500 }}>{error}</div>}
        {success && <div style={{ background: 'var(--success-soft)', color: 'var(--success)', padding: '10px 16px', borderRadius: 8, marginBottom: 20, fontSize: 13, fontWeight: 500 }}>{success}</div>}

        {!showForgot ? (
          <form onSubmit={handleSubmit}>
            {mode === 'register' && (
              <>
                <div className="form-group">
                  <label className="form-label" style={{ textAlign: 'left' }}>Full Name</label>
                  <input type="text" className="form-input" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ textAlign: 'left' }}>Admin Code</label>
                  <input type="text" className="form-input" placeholder="Enter admin registration code" value={adminCode} onChange={(e) => setAdminCode(e.target.value)} required />
                </div>
              </>
            )}

            <div className="form-group">
              <label className="form-label" style={{ textAlign: 'left' }}>Email</label>
              <input type="email" className="form-input" placeholder="admin@company.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="form-label" style={{ textAlign: 'left' }}>Password</label>
              <div style={{ position: 'relative' }}>
                <input type={showPassword ? 'text' : 'password'} className="form-input" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                <button type="button" onClick={() => setShowPassword(!showPassword)} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#9ca3af', cursor: 'pointer', fontSize: 18, padding: 4 }}>
                  {showPassword ? '🙈' : '👁️'}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={loading}>
              <Icon name="login" size={14} /> {loading ? 'Please wait...' : mode === 'login' ? 'Login' : 'Register'}
            </button>

            <button type="button" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'center', marginTop: 12 }}
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setEmail('');
                setPassword('');
                setName('');
                setAdminCode('');

                setError('');
                setSuccess('');
              }}>
              {mode === 'login' ? 'New admin? Register here' : 'Already registered? Login'}
            </button>

            {mode === 'login' && (
              <button type="button" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'center', marginTop: 4 }} onClick={() => {
                setShowForgot(true);
                setForgotEmail(email);
                setError('');
                setSuccess('');
              }}>
                Forgot Password?
              </button>
            )}

            <button type="button" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'center', marginTop: 4 }} onClick={() => router.push('/login')}>
              Back
            </button>
          </form>
        ) : (
          <div>
            <div className="form-group">
              <label className="form-label" style={{ textAlign: 'left' }}>Email</label>
              <input type="email" className="form-input" placeholder="admin@company.com" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} />
            </div>

            {forgotOtpSent && (
              <>
                <div className="form-group">
                  <label className="form-label" style={{ textAlign: 'left' }}>OTP</label>
                  <input type="text" className="form-input" placeholder="Enter OTP" value={forgotOtp} onChange={(e) => setForgotOtp(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ textAlign: 'left' }}>New Password</label>
                  <input type="password" className="form-input" placeholder="Enter new password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                </div>
              </>
            )}

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={forgotOtpSent ? handleForgotReset : handleForgotRequest}
              disabled={loading}
            >
              {loading ? 'Please wait...' : forgotOtpSent ? 'Reset Password' : 'Send OTP'}
            </button>
            <button type="button" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'center', marginTop: 8 }} onClick={() => {
              setShowForgot(false);
              setForgotOtpSent(false);
              setForgotOtp('');
              setNewPassword('');
              setError('');
              setSuccess('');
            }}>
              Back to Login
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
