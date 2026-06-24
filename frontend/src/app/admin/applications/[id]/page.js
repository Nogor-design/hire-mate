'use client';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import api from '@/lib/api';
import StatusBadge from '@/components/StatusBadge';
import ScoreBar from '@/components/ScoreBar';
import AgentPipeline from '@/components/AgentPipeline';

export default function AdminApplicationDetail() {
 const { id } = useParams();
 const router = useRouter();
 const [app, setApp] = useState(null);
 const [loading, setLoading] = useState(true);
 const [notFound, setNotFound] = useState(false);

 useEffect(() => {
 api.getApplication(id)
 .then((data) => {
 setNotFound(false);
 setApp(data);
 })
 .catch((err) => {
 setApp(null);
 if (err?.status === 404) {
 setNotFound(true);
 return;
 }
 console.error(err);
 })
 .finally(() => setLoading(false));
 }, [id]);

 const handleStatusChange = async (status) => {
 try {
 const updated = await api.updateApplicationStatus(id, status);
 setApp(updated);
 } catch (err) { alert(err.message); }
 };

 if (loading) return <div className="animate-fade"><div className="skeleton" style={{ height: 400 }} /></div>;
 if (notFound || !app) {
 return (
 <div className="animate-fade">
 <div className="card" style={{ padding: 24 }}>
 <h3 style={{ marginBottom: 8 }}>Application not found</h3>
 <p style={{ color: 'var(--text-muted)', marginBottom: 16 }}>
 This application may have been removed or the link is invalid.
 </p>
 <button className="btn btn-secondary" onClick={() => router.push('/admin/applications')}>
 Back to Applications
 </button>
 </div>
 </div>
 );
 }

 return (
 <div className="animate-fade">
 <button className="btn btn-ghost" onClick={() => router.back()} style={{ marginBottom: 16 }}>← Back</button>

 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
 <div>
 <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>{app.student?.name}</h1>
 <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>{app.student?.email}{app.student?.phone ? ` · ${app.student.phone}` : ''}</p>
 <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>Applied for: <strong>{app.job?.title || '—'}</strong>{app.job?.department ? ` · ${app.job.department}` : ''}</p>
 </div>
 <StatusBadge status={app.status} />
 </div>

 {/* AI Evaluation */}
 {app.aiScore != null && (
 <div className="card" style={{ marginBottom: 24 }}>
 <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}> AI Evaluation</h3>
 <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16 }}>
 <ScoreBar score={app.aiScore} />
 <span className={`badge ${app.aiRecommendation === 'SELECT' ? 'badge-success' : 'badge-danger'}`}>{app.aiRecommendation}</span>
 </div>
 {app.aiReasoning && <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: 16 }}>{app.aiReasoning}</p>}

 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
 {app.aiStrengths?.length > 0 && (
 <div className="ai-analysis"><div className="ai-analysis-header"><div className="ai-icon"></div><h4>Strengths</h4></div>
 <div className="ai-analysis-body"><ul className="ai-list strengths">{app.aiStrengths.map((s, i) => <li key={i}>{s}</li>)}</ul></div></div>
 )}
 {app.aiWeaknesses?.length > 0 && (
 <div className="ai-analysis"><div className="ai-analysis-header"><div className="ai-icon" style={{ background: 'linear-gradient(135deg, #ef4444, #f97316)' }}></div><h4>Weaknesses</h4></div>
 <div className="ai-analysis-body"><ul className="ai-list weaknesses">{app.aiWeaknesses.map((w, i) => <li key={i}>{w}</li>)}</ul></div></div>
 )}
 </div>
 </div>
 )}

 {/* Agent Pipeline */}
 {app.agentSteps && app.agentSteps.length > 0 && (
 <div style={{ marginBottom: 24 }}>
 <AgentPipeline agentSteps={app.agentSteps} evaluationTimeSeconds={app.evaluationTimeSeconds} />
 </div>
 )}

 {/* Links */}
 {(app.portfolioUrl || app.githubUrl || app.resumeUrl) && (
 <div className="card" style={{ marginBottom: 24 }}>
 <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 12 }}> Links</h3>
 <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
 {app.portfolioUrl && <a href={app.portfolioUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-secondary"> Portfolio</a>}
 {app.githubUrl && <a href={app.githubUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-secondary"> GitHub</a>}
 {app.resumeUrl && <a href={app.resumeUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-secondary"> Resume</a>}
 </div>
 </div>
 )}

 {/* Answers */}
 {app.answers && Object.keys(app.answers).length > 0 && (
 <div className="card" style={{ marginBottom: 24 }}>
 <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}> Application Answers</h3>
 {Object.entries(app.answers).map(([key, val], i) => {
 const answerText = typeof val === 'object' && val !== null ? (val.answer || JSON.stringify(val)) : val;
 return (
 <div key={i} style={{ marginBottom: 16 }}>
 <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 4 }}>
 {typeof val === 'object' && val?.questionText ? val.questionText : `Q${i + 1}`}
 </div>
 <p style={{ fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.6 }}>{answerText}</p>
 </div>
 );
 })}
 </div>
 )}

 {/* Status Actions */}
 <div className="card">
 <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 12 }}> Update Status</h3>
 <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
 {['SELECTED_FOR_TASK', 'INTERVIEW_SCHEDULED', 'HIRED', 'REJECTED'].map(s => (
 <button key={s} className={`btn btn-sm ${app.status === s ? 'btn-primary' : 'btn-secondary'}`}
 onClick={() => handleStatusChange(s)} disabled={app.status === s}>
 {s.replace(/_/g, ' ')}
 </button>
 ))}
 </div>
 </div>
 </div>
 );
}
