'use client';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { logout as doLogout } from '@/lib/api';
import Icon from '@/components/Icon';

const ADMIN_LINKS = [
 { href: '/admin/dashboard', icon: 'dashboard', label: 'Overview' },
 { href: '/admin/positions', icon: 'briefcase', label: 'Positions' },
 { href: '/admin/applications', icon: 'list', label: 'Candidates' },
 { href: '/admin/tasks', icon: 'check-square', label: 'Tasks' },
 { href: '/admin/interviews', icon: 'calendar', label: 'Interviews' },
];

const STUDENT_LINKS = [
 { href: '/student/dashboard', icon: 'dashboard', label: 'Dashboard' },
 { href: '/student/careers', icon: 'briefcase', label: 'Open Positions' },
 { href: '/student/applications', icon: 'list', label: 'My Applications' },
 { href: '/student/tasks', icon: 'check-square', label: 'Tasks' },
 { href: '/student/interviews', icon: 'calendar', label: 'Interviews' },
];

export default function Sidebar({ role }) {
 const pathname = usePathname();
 const [isOpen, setIsOpen] = useState(false);
 const userJson = useSyncExternalStore(
 (onStoreChange) => {
 if (typeof window === 'undefined') return () => {};
 window.addEventListener('storage', onStoreChange);
 return () => window.removeEventListener('storage', onStoreChange);
 },
 () => localStorage.getItem('hm_user') || '',
 () => ''
 );
 const user = useMemo(() => {
 if (!userJson) return null;
 try {
 return JSON.parse(userJson);
 } catch {
 return null;
 }
 }, [userJson]);

 const links = role === 'ADMIN' ? ADMIN_LINKS : STUDENT_LINKS;

 return (
 <>
 <button className="sidebar-toggle" onClick={() => setIsOpen(!isOpen)}>
 <Icon name={isOpen ? 'close' : 'menu'} size={18} />
 </button>
 <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
 <div className="sidebar-brand">
          <Image src="/logo.png" alt="HireMate" width={36} height={36} style={{ borderRadius: 8, boxShadow: '0 0 20px rgba(34, 197, 94, 0.3)' }} />
 <div style={{ marginTop: 10 }}>
  <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.5px', color: '#E4F0E8' }}>Hire</span>
  <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.5px', color: '#22C55E', textShadow: '0 0 20px rgba(34, 197, 94, 0.5)' }}>Mate</span>
  <div style={{ marginTop: 6, display: 'inline-block', marginLeft: 8, padding: '2px 8px', borderRadius: 6, background: 'rgba(34, 197, 94, 0.1)', border: '1px solid rgba(34, 197, 94, 0.2)', fontSize: 10, fontWeight: 600, letterSpacing: '1.5px', textTransform: 'uppercase', color: '#4ADE80' }}>{role === 'ADMIN' ? 'ADMIN' : 'STUDENT'}</div>
 </div>
 </div>

 <nav className="sidebar-nav">
 {links.map((link) => (
 <Link
 key={link.href}
 href={link.href}
 className={`sidebar-link ${pathname === link.href || (link.href !== '/admin/dashboard' && link.href !== '/student/dashboard' && pathname?.startsWith(link.href)) ? 'active' : ''}`}
 onClick={() => setIsOpen(false)}
 >
 <span className="link-icon"><Icon name={link.icon} size={16} /></span>
 <span>{link.label}</span>
 </Link>
 ))}
 </nav>

 <div className="sidebar-footer">
 <div className="user-info">
 <div className="avatar">{user?.name?.[0] || '?'}</div>
 <div className="user-details">
 <span className="user-name">{user?.name}</span>
 <span className="user-email">{user?.email}</span>
 </div>
 </div>
 <button className="btn btn-ghost btn-sm" onClick={doLogout} style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}>
 <Icon name="logout" size={14} /> Logout
 </button>
 </div>
 </aside>
 </>
 );
}
