'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import StatusBadge from '@/components/StatusBadge';
import ScoreBar from '@/components/ScoreBar';

export default function AdminApplicationsPage() {
 const router = useRouter();
 const [applications, setApplications] = useState([]);
 const [positions, setPositions] = useState([]);
 const [loading, setLoading] = useState(true);
 const [filterStatus, setFilterStatus] = useState('');
 const [filterJob, setFilterJob] = useState('');

 useEffect(() => {
 Promise.all([api.getApplications(), api.getAllPositions()])
 .then(([a, p]) => { setApplications(a); setPositions(p); })
 .catch(console.error)
 .finally(() => setLoading(false));
 }, []);

 const statuses = ['PENDING', 'AI_REVIEWED', 'SELECTED_FOR_TASK', 'TASK_SUBMITTED', 'INTERVIEW_SCHEDULED', 'HIRED', 'REJECTED'];
 const filtered = applications.filter(a =>
 (!filterStatus || a.status === filterStatus) &&
 (!filterJob || a.jobId === filterJob)
 );

 return (
 <div className="animate-fade">
 <div className="page-header">
 <h1>Candidates</h1>
 <p>{filtered.length} applicant{filtered.length !== 1 ? 's' : ''}</p>
 </div>

 <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
 <select className="form-input" style={{ width: 200 }} value={filterJob} onChange={e => setFilterJob(e.target.value)}>
 <option value="">All Positions</option>
 {positions.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
 </select>
 <select className="form-input" style={{ width: 180 }} value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
 <option value="">All Statuses</option>
 {statuses.map(s => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
 </select>
 </div>

 {loading ? (
 <div className="skeleton" style={{ height: 300 }} />
 ) : (
 <div className="table-container">
 <table className="data-table applications-table">
 <thead>
 <tr>
 <th className="col-name">Name</th>
 <th className="col-email">Email</th>
 <th className="col-position">Position</th>
 <th className="col-score">AI Score</th>
 <th className="col-rec">Rec.</th>
 <th className="col-status">Status</th>
 <th className="col-date">Applied</th>
 </tr>
 </thead>
 <tbody>
 {filtered.map(app => (
 <tr key={app.id} style={{ cursor: 'pointer' }} onClick={() => router.push(`/admin/applications/${app.id}`)}>
 <td className="col-name" style={{ fontWeight: 600 }}>{app.student?.name}</td>
 <td className="col-email" style={{ color: 'var(--text-muted)', fontSize: 13 }}>{app.student?.email}</td>
 <td className="col-position" style={{ fontSize: 13 }}>{app.job?.title || '-'}</td>
 <td className="col-score">{app.aiScore != null ? <ScoreBar score={app.aiScore} /> : '-'}</td>
 <td className="col-rec"><span className={`badge ${app.aiRecommendation === 'SELECT' ? 'badge-success' : 'badge-danger'}`}>{app.aiRecommendation || '-'}</span></td>
 <td className="col-status"><StatusBadge status={app.status} /></td>
 <td className="col-date" style={{ color: 'var(--text-muted)', fontSize: 13 }}>{new Date(app.createdAt).toLocaleDateString()}</td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 )}
 </div>
 );
}
