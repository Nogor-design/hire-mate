'use client';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';

export default function LoginPage() {
 const router = useRouter();

 return (
 <div className="login-container">
 <div className="login-card animate-fade">
        <Image src="/logo.png" alt="HireMate" width={64} height={64} style={{ borderRadius: 12, marginBottom: 12, boxShadow: '0 0 25px rgba(34, 197, 94, 0.3)' }} />
 <h1>HireMate</h1>
        <p style={{ color: '#9ca3af', fontSize: 14, marginTop: 4 }}>AI-Powered Hiring Platform</p>
      <p className="subtitle">Web 4.0 Enterprise - Recruitment Portal</p>

 <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 28 }}>
 Select your portal to continue
 </p>

 <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
 <button
 className="btn btn-primary"
 style={{ width: '100%', justifyContent: 'center', padding: '16px 24px', fontSize: 16 }}
 onClick={() => router.push('/login/admin')}
 >
 <Icon name="shield" size={16} /> Admin Login
 </button>

 <button
 className="btn btn-secondary"
 style={{ width: '100%', justifyContent: 'center', padding: '16px 24px', fontSize: 16 }}
 onClick={() => router.push('/login/student')}
 >
 <Icon name="student" size={16} /> Student Login
 </button>
 </div>
 </div>
 </div>
 );
}
