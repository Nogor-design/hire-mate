'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import StatusBadge from '@/components/StatusBadge';
import AgentPipeline from '@/components/AgentPipeline';

export default function StudentApplicationsPage() {
 const router = useRouter();
 const [applications, setApplications] = useState([]);
 const [loading, setLoading] = useState(true);

 useEffect(() => {
 api.getApplications().then(setApplications).catch(console.error).finally(() => setLoading(false));
 }, []);

 return (
 <div className="animate-fade">
 <div className="page-header">
 <h1>My Applications</h1>
 <p>Track all your job applications</p>
 </div>

 {loading ? (
 <div>{[1,2].map(i => <div key={i} className="skeleton" style={{ height: 120, marginBottom: 16 }} />)}</div>
 ) : applications.length === 0 ? (
 <div className="card">
 <div className="empty-state">
 <div className="empty-icon"></div>
 <h3>No applications yet</h3>
 <p>Browse open positions and apply to get started.</p>
 <button className="btn btn-primary" onClick={() => router.push('/student/careers')} style={{ marginTop: 12 }}>Browse Positions</button>
 </div>
 </div>
 ) : (
 <div style={{ display: 'grid', gap: 16 }}>
 {applications.map(app => {
  const needsScreening = app.status === 'SELECTED_FOR_TASK' && !app.screeningAnswers && (app.aiScreeningQuestions?.length ?? 0) > 0;
  return (
  <div key={app.id} className="card">
 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
 <div style={{ flex: 1 }}>
 <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
 <h3 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>{app.job?.title || 'Unknown Position'}</h3>
 <StatusBadge status={app.status} />
 </div>
 <div style={{ display: 'flex', gap: 16, fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
 {app.job?.department && <span> {app.job.department}</span>}
 <span> Applied: {new Date(app.createdAt).toLocaleDateString()}</span>
 </div>
 {needsScreening && (
 <button
   className="btn btn-primary btn-sm"
   style={{ marginTop: 8 }}
   onClick={() => router.push(`/student/applications/${app.id}`)}
 >
   Complete Screening Test →
 </button>
 )}
  {app.agentSteps && app.agentSteps.length > 0 && (
    <details style={{ marginTop: 12 }}>
      <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--accent)', fontWeight: 500 }}>🤖 View Agent Pipeline ({app.agentSteps.length} steps)</summary>
      <div style={{ marginTop: 8 }}>
        <AgentPipeline agentSteps={app.agentSteps} evaluationTimeSeconds={app.evaluationTimeSeconds} />
      </div>
    </details>
  )}
   </div>
  </div>
  </div>
  );
 })}
 </div>
 )}
 </div>
 );
}
