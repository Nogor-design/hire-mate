'use client';
import { useState, useEffect } from 'react';
import api from '@/lib/api';
import Modal from '@/components/Modal';

export default function AdminTasksPage() {
 const [tasks, setTasks] = useState([]);
 const [positions, setPositions] = useState([]);
 const [loading, setLoading] = useState(true);
 const [modal, setModal] = useState(false);
 const [saving, setSaving] = useState(false);
 const [form, setForm] = useState({ title: '', description: '', deadline: '', jobId: '' });
 const [viewTask, setViewTask] = useState(null);

 useEffect(() => {
 Promise.all([api.getTasks(), api.getAllPositions()])
 .then(([t, p]) => { setTasks(t); setPositions(p); })
 .catch(console.error)
 .finally(() => setLoading(false));
 }, []);

 const handleCreate = async (e) => {
 e.preventDefault();
 setSaving(true);
 try {
 await api.createTask(form);
 const updated = await api.getTasks();
 setTasks(updated);
 setModal(false);
 setForm({ title: '', description: '', deadline: '', jobId: '' });
 } catch (err) { alert(err.message); }
 finally { setSaving(false); }
 };

 return (
 <div className="animate-fade">
 <div className="page-header page-header-split">
 <div className="page-header-content"><h1>Tasks</h1><p>Create and manage tasks for candidates</p></div>
 <button className="btn btn-primary" onClick={() => setModal(true)}>+ Create Task</button>
 </div>

 {loading ? (
 <div>{[1,2].map(i => <div key={i} className="skeleton" style={{ height: 120, marginBottom: 16 }} />)}</div>
 ) : tasks.length === 0 ? (
 <div className="card"><div className="empty-state"><div className="empty-icon"></div><h3>No tasks yet</h3><p>Create a task to assign to selected candidates.</p></div></div>
 ) : (
 <div style={{ display: 'grid', gap: 16 }}>
 {tasks.map(task => (
 <div key={task.id} className="card" style={{ cursor: 'pointer' }} onClick={() => setViewTask(viewTask?.id === task.id ? null : task)}>
 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
 <div style={{ flex: 1 }}>
 <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
 <h3 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>{task.title}</h3>
 {task.job && <span className="badge badge-info">{task.job.title}</span>}
 </div>
 <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>{task.description.slice(0, 200)}</p>
 <div style={{ display: 'flex', gap: 12, fontSize: 13, color: 'var(--text-muted)' }}>
 <span> Deadline: {new Date(task.deadline).toLocaleDateString()}</span>
 <span> {task.submissions?.length || 0} submissions</span>
 </div>
 </div>
 </div>

 {viewTask?.id === task.id && task.submissions?.length > 0 && (
 <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
 <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Submissions</h4>
 {task.submissions.map(sub => (
 <div key={sub.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
 <div><span style={{ fontWeight: 500 }}>{sub.student?.name}</span><span style={{ color: 'var(--text-muted)', fontSize: 13, marginLeft: 8 }}>{sub.student?.email}</span></div>
 <a href={sub.submissionLink} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-secondary" onClick={e => e.stopPropagation()}>View →</a>
 </div>
 ))}
 </div>
 )}
 </div>
 ))}
 </div>
 )}

 <Modal open={modal} onClose={() => setModal(false)} title="Create Task">
 <form onSubmit={handleCreate}>
 <div className="form-group"><label className="form-label">Position (optional)</label>
 <select className="form-input" value={form.jobId} onChange={e => setForm({ ...form, jobId: e.target.value })}>
 <option value="">General (no position)</option>
 {positions.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
 </select></div>
 <div className="form-group"><label className="form-label">Title *</label>
 <input className="form-input" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required /></div>
 <div className="form-group"><label className="form-label">Description *</label>
 <textarea className="form-input" rows={4} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} required /></div>
 <div className="form-group"><label className="form-label">Deadline *</label>
 <input type="datetime-local" className="form-input" value={form.deadline} onChange={e => setForm({ ...form, deadline: e.target.value })} required /></div>
 <div className="modal-actions">
 <button type="button" className="btn btn-secondary" onClick={() => setModal(false)}>Cancel</button>
 <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? ' Creating...' : '+ Create'}</button>
 </div>
 </form>
 </Modal>
 </div>
 );
}
