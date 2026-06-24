'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getToken, getUser } from '@/lib/api';
import Sidebar from '@/components/Sidebar';

export default function AdminLayout({ children }) {
 const router = useRouter();

 useEffect(() => {
 const token = getToken();
 const user = getUser();
 if (!token) { router.replace('/login'); return; }
 if (user?.role !== 'ADMIN') { router.replace('/student/dashboard'); return; }
 }, [router]);

 return (
 <div className="dashboard-layout">
 <Sidebar role="ADMIN" />
 <main className="dashboard-main">{children}</main>
 </div>
 );
}
