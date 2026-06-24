'use client';
import { useState, useEffect } from 'react';
import api from '@/lib/api';
import StatusBadge from '@/components/StatusBadge';

export default function StudentInterviews() {
 const [interviews, setInterviews] = useState([]);
 const [loading, setLoading] = useState(true);
 const [rescheduleId, setRescheduleId] = useState(null);

 useEffect(() => {
 api.getInterviews().then(setInterviews).catch(console.error).finally(() => setLoading(false));
 }, []);

 const handleReschedule = async (id) => {
 try {
 const updated = await api.rescheduleInterview(id);
 setInterviews(interviews.map(i => i.id === id ? updated : i));
 setRescheduleId(null);
 } catch (err) {
 alert(err.message);
 }
 };

 return (
 <div className="animate-fade">
 <div className="page-header">
 <h1>My Interviews</h1>
 <p>View your scheduled interviews and request changes</p>
 </div>

 {loading ? (
 <div>
 {[1,2].map(i => <div key={i} className="skeleton" style={{ height: 140, marginBottom: 16 }} />)}
 </div>
 ) : interviews.length === 0 ? (
 <div className="card">
 <div className="empty-state">
 <div className="empty-icon"></div>
 <h3>No interviews scheduled</h3>
 <p>Interviews will appear here after you complete the task round.</p>
 </div>
 </div>
 ) : (
 <div style={{ display: 'grid', gap: 16 }}>
 {interviews.map((iv) => {
 const date = new Date(iv.scheduledAt);
 const isPast = date < new Date();

 return (
 <div key={iv.id} className="card">
 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
 <div>
 <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
 <div style={{
 width: 56, height: 56, borderRadius: 12,
 background: 'linear-gradient(135deg, #22C55E, #8b5cf6)',
 display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
 color: 'white', fontWeight: 700,
 }}>
 <span style={{ fontSize: 18, lineHeight: 1 }}>{date.getDate()}</span>
 <span style={{ fontSize: 11, opacity: 0.8 }}>{date.toLocaleString('default', { month: 'short' })}</span>
 </div>
 <div>
 <div style={{ fontSize: 16, fontWeight: 600 }}>Interview</div>
 <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
 {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {iv.duration} min
 </div>
 </div>
 </div>

 <StatusBadge status={iv.status} />

 {iv.meetLink && (
 <div style={{ marginTop: 12 }}>
 <a href={iv.meetLink} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-primary">
 Join Google Meet
 </a>
 </div>
 )}
 </div>

 <div style={{ textAlign: 'right' }}>
 {!isPast && iv.status === 'SCHEDULED' && (
 <button
 className="btn btn-sm btn-secondary"
 onClick={() => handleReschedule(iv.id)}
 >
 Request Reschedule
 </button>
 )}
 {iv.status === 'RESCHEDULE_REQUESTED' && (
 <p style={{ fontSize: 13, color: 'var(--warning)' }}>Reschedule requested — waiting for confirmation</p>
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
