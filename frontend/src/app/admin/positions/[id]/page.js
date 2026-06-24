'use client';
import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import api from '@/lib/api';
import StatusBadge from '@/components/StatusBadge';
import ScoreBar from '@/components/ScoreBar';

export default function AdminPositionDetailPage() {
 const { id } = useParams();
 const [position, setPosition] = useState(null);
 const [applications, setApplications] = useState([]);
 const [loading, setLoading] = useState(true);

 useEffect(() => {
 Promise.all([api.getPosition(id), api.getApplications(id)])
 .then(([p, a]) => { setPosition(p); setApplications(a); })
 .catch(console.error)
 .finally(() => setLoading(false));
 }, [id]);

 if (loading) return <div className="animate-fade"><div className="skeleton" style={{ height: 300 }} /></div>;
 if (!position) return <div className="card"><p>Position not found</p></div>;

 return (
 <div className="animate-fade">
 <div className="page-header">
 <div>
 <h1>{position.title}</h1>
 <div style={{ display: 'flex', gap: 12, fontSize: 13, color: 'var(--text-muted)' }}>
 {position.department && <span> {position.department}</span>}
 {position.location && <span> {position.location}</span>}
 <span> Deadline: {new Date(position.deadline).toLocaleDateString()}</span>
 <span className={`badge ${position.status === 'OPEN' ? 'badge-success' : 'badge-danger'}`}>{position.status}</span>
 </div>
 </div>
 </div>

 <div className="stats-grid" style={{ marginBottom: 24 }}>
 <div className="stat-card">
 <div className="stat-value">{applications.length}</div>
 <div className="stat-label">Total Applicants</div>
 </div>
 <div className="stat-card">
 <div className="stat-value">{applications.filter(a => a.status === 'SELECTED_FOR_TASK').length}</div>
 <div className="stat-label">Selected</div>
 </div>
 <div className="stat-card">
 <div className="stat-value">{applications.filter(a => a.aiScore != null).length ? Math.round(applications.filter(a => a.aiScore != null).reduce((s, a) => s + a.aiScore, 0) / applications.filter(a => a.aiScore != null).length) : 0}</div>
 <div className="stat-label">Avg AI Score</div>
 </div>
 <div className="stat-card">
 <div className="stat-value">{applications.filter(a => a.status === 'REJECTED').length}</div>
 <div className="stat-label">Rejected</div>
 </div>
 </div>

 <h2 style={{ fontSize: 18, marginBottom: 16 }}>Applicants</h2>
 {applications.length === 0 ? (
 <div className="card"><div className="empty-state"><div className="empty-icon"></div><h3>No applicants yet</h3></div></div>
 ) : (
 <div className="table-container">
 <table>
 <thead><tr><th>Name</th><th>Email</th><th>AI Score</th><th>Recommendation</th><th>Status</th><th>Applied</th></tr></thead>
 <tbody>
 {applications.map(app => (
 <tr key={app.id} style={{ cursor: 'pointer' }} onClick={() => window.location.href = `/admin/applications/${app.id}`}>
 <td style={{ fontWeight: 600 }}>{app.student?.name}</td>
 <td style={{ color: 'var(--text-muted)' }}>{app.student?.email}</td>
 <td>{app.aiScore != null ? <ScoreBar score={app.aiScore} /> : '—'}</td>
 <td><span className={`badge ${app.aiRecommendation === 'SELECT' ? 'badge-success' : 'badge-danger'}`}>{app.aiRecommendation || '—'}</span></td>
 <td><StatusBadge status={app.status} /></td>
 <td style={{ color: 'var(--text-muted)', fontSize: 13 }}>{new Date(app.createdAt).toLocaleDateString()}</td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 )}
 </div>
 );
}
