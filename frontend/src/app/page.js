'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getToken, getUser } from '@/lib/api';

export default function HomePage() {
 const router = useRouter();

 useEffect(() => {
 const token = getToken();
 const user = getUser();
 if (!token) {
 router.replace('/login');
 } else if (user?.role === 'ADMIN') {
 router.replace('/admin/dashboard');
 } else {
 router.replace('/student/dashboard');
 }
 }, [router]);

 return (
 <div className="login-container">
 <div style={{ textAlign: 'center' }}>
 <h1 style={{ fontSize: 40, fontWeight: 800, background: 'linear-gradient(135deg, #4ADE80, #22C55E)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
 HireMate
 </h1>
 <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>Redirecting...</p>
 </div>
 </div>
 );
}
