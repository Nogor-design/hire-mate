'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getToken, getUser } from '@/lib/api';
import Sidebar from '@/components/Sidebar';

export default function StudentLayout({ children }) {
 const router = useRouter();

 useEffect(() => {
 const token = getToken();
 const user = getUser();
 if (!token) { router.replace('/login'); return; }
 if (user?.role === 'ADMIN') { router.replace('/admin/dashboard'); return; }
 }, [router]);

 return (
 <div className="dashboard-layout">
 <Sidebar role="STUDENT" />
 <main className="dashboard-main">{children}</main>
 </div>
 );
}
