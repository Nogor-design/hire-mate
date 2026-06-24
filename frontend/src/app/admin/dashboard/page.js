'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';

export default function AdminDashboard() {
 const router = useRouter();
 const [stats, setStats] = useState(null);
 const [applications, setApplications] = useState([]);
 const [loading, setLoading] = useState(true);

 useEffect(() => {
 Promise.all([api.getApplicationStats(), api.getApplications()])
 .then(([s, a]) => { setStats(s); setApplications(a.slice(0, 8)); })
 .catch(console.error)
 .finally(() => setLoading(false));
 }, []);

 if (loading) {
 return (
 <div className="animate-fade">
 <div className="page-header"><h1>Dashboard</h1></div>
 <div className="stats-grid">{[1,2,3,4].map(i => <div key={i} className="skeleton" style={{ height: 120 }} />)}</div>
 </div>
 );
 }

 const statCards = [
 { icon: 'Open', label: 'Open Positions', value: stats?.openPositions || 0, color: 'var(--accent)' },
 { icon: 'Total', label: 'Total Candidates', value: stats?.total || 0, color: 'var(--info)' },
 { icon: 'AI', label: 'AI Reviewed', value: stats?.aiReviewed || 0, color: 'var(--warning)' },
 { icon: 'Sel', label: 'Selected', value: stats?.selected || 0, color: 'var(--success)' },
 { icon: 'Int', label: 'Interviews', value: stats?.interviewed || 0, color: '#8b5cf6' },
 { icon: 'Hire', label: 'Hired', value: stats?.hired || 0, color: '#22C55E' },
 { icon: 'Rej', label: 'Rejected', value: stats?.rejected || 0, color: 'var(--danger)' },
 { icon: 'Pend', label: 'Pending', value: stats?.pending || 0, color: 'var(--text-muted)' },
 ];

 return (
 <div className="animate-fade">
 <div className="page-header">
 <h1>Dashboard</h1>
 <p>Recruitment overview</p>
 </div>

 <div className="stats-grid admin-stats-grid">
 {statCards.map((s, i) => (
 <div key={i} className="stat-card">
 <div className="stat-icon" style={{ background: `${s.color}15`, color: s.color }}>{s.icon}</div>
 <div className="stat-value">{s.value}</div>
 <div className="stat-label">{s.label}</div>
 </div>
 ))}
 </div>

 <div style={{ marginTop: 28 }}>
 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
 <h2 style={{ fontSize: 18, fontWeight: 600 }}>Recent Applications</h2>
 <button className="btn btn-sm btn-secondary" onClick={() => router.push('/admin/applications')}>View All -</button>
 </div>
 <div className="table-container">
 <table className="data-table applications-table">
 <thead>
 <tr>
 <th className="col-name">Name</th>
 <th className="col-position">Position</th>
 <th className="col-score">AI Score</th>
 <th className="col-status">Status</th>
 <th className="col-date">Date</th>
 </tr>
 </thead>
 <tbody>
 {applications.map(app => (
 <tr key={app.id} style={{ cursor: 'pointer' }} onClick={() => router.push(`/admin/applications/${app.id}`)}>
 <td className="col-name" style={{ fontWeight: 600 }}>{app.student?.name}</td>
 <td className="col-position" style={{ color: 'var(--text-muted)' }}>{app.job?.title || '-'}</td>
 <td className="col-score">{app.aiScore != null ? <span style={{ color: app.aiScore >= 60 ? 'var(--success)' : 'var(--danger)' }}>{app.aiScore}/100</span> : '-'}</td>
 <td className="col-status"><span className={`badge ${app.status === 'HIRED' ? 'badge-success' : app.status === 'REJECTED' ? 'badge-danger' : 'badge-info'}`}>{app.status.replace(/_/g, ' ')}</span></td>
 <td className="col-date" style={{ color: 'var(--text-muted)', fontSize: 13 }}>{new Date(app.createdAt).toLocaleDateString()}</td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>
 </div>
 );
}
