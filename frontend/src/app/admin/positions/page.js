'use client';
import { useState, useEffect } from 'react';
import api from '@/lib/api';
import Modal from '@/components/Modal';

export default function AdminPositionsPage() {
 const [positions, setPositions] = useState([]);
 const [loading, setLoading] = useState(true);
 const [modal, setModal] = useState(false);
 const [editId, setEditId] = useState(null);
 const [saving, setSaving] = useState(false);
 const [form, setForm] = useState({ title: '', department: '', location: '', description: '', responsibilities: '', requirements: '', skills: '', deadline: '', questions: [] });
 const [newQ, setNewQ] = useState({ questionText: '', type: 'TEXT' });

 useEffect(() => {
 load();
 }, []);

 const load = () => api.getAllPositions().then(setPositions).catch(console.error).finally(() => setLoading(false));

 const openCreate = () => {
 setEditId(null);
 setForm({ title: '', department: '', location: '', description: '', responsibilities: '', requirements: '', skills: '', deadline: '', questions: [] });
 setModal(true);
 };

 const openEdit = (pos) => {
 setEditId(pos.id);
 setForm({
 title: pos.title, department: pos.department || '', location: pos.location || '',
 description: pos.description, responsibilities: pos.responsibilities || '',
 requirements: pos.requirements || '', skills: pos.skills || '',
 deadline: pos.deadline?.slice(0, 16) || '',
 questions: pos.questions || [],
 });
 setModal(true);
 };

 const addQuestion = () => {
 if (!newQ.questionText.trim()) return;
 setForm({ ...form, questions: [...form.questions, { ...newQ, sortOrder: form.questions.length }] });
 setNewQ({ questionText: '', type: 'TEXT' });
 };

 const removeQuestion = (i) => {
 setForm({ ...form, questions: form.questions.filter((_, idx) => idx !== i) });
 };

 const handleSave = async (e) => {
 e.preventDefault();
 let payload = { ...form };
 if (editId && form.questions.length === 0) {
  const ok = confirm('This will remove all custom application questions for this position. Continue?');
  if (!ok) return;
  payload = { ...payload, clearQuestions: true };
 }
  setSaving(true);
  try {
  if (editId) {
 await api.updatePosition(editId, payload);
  } else {
 await api.createPosition(payload);
  }
  setModal(false);
  load();
 } catch (err) {
 alert(err.message);
 } finally {
 setSaving(false);
 }
 };

 const toggleStatus = async (pos) => {
 await api.updatePosition(pos.id, { status: pos.status === 'OPEN' ? 'CLOSED' : 'OPEN' });
 load();
 };

 const handleDelete = async (id) => {
 if (!confirm('Delete this position and all related data?')) return;
 await api.deletePosition(id);
 load();
 };

 return (
 <div className="animate-fade">
 <div className="page-header page-header-split">
 <div className="page-header-content">
 <h1>Positions</h1>
 <p>Manage job openings and custom application questions</p>
 </div>
 <button className="btn btn-primary" onClick={openCreate}>+ Create Position</button>
 </div>

 {loading ? (
 <div>{[1,2].map(i => <div key={i} className="skeleton" style={{ height: 120, marginBottom: 16 }} />)}</div>
 ) : positions.length === 0 ? (
 <div className="card"><div className="empty-state"><div className="empty-icon"></div><h3>No positions yet</h3><p>Create your first job position to start receiving applications.</p></div></div>
 ) : (
  <div style={{ display: 'grid', gap: 16 }}>
  {positions.map(pos => (
  <div key={pos.id} className="card position-card">
  <div className="position-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
  <div style={{ flex: 1 }}>
  <div className="position-card-title-row" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
  <h3 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>{pos.title}</h3>
  <span className={`badge ${pos.status === 'OPEN' ? 'badge-success' : 'badge-danger'}`}>{pos.status}</span>
  </div>
  <div className="position-card-meta" style={{ display: 'flex', gap: 16, fontSize: 13, color: 'var(--text-muted)', marginBottom: 8 }}>
  {pos.department && <span> {pos.department}</span>}
  {pos.location && <span> {pos.location}</span>}
  <span> Deadline: {new Date(pos.deadline).toLocaleDateString()}</span>
  </div>
  <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 8 }}>{pos.description.slice(0, 200)}{pos.description.length > 200 ? '...' : ''}</p>
  <div className="position-card-stats" style={{ display: 'flex', gap: 12, fontSize: 13, color: 'var(--text-muted)' }}>
  <span> {pos._count?.applications || 0} applicants</span>
  <span> {pos.questions?.length || 0} questions</span>
  {pos._count?.tasks > 0 && <span> {pos._count.tasks} tasks</span>}
  </div>
  </div>
  <div className="position-card-actions" style={{ display: 'flex', gap: 8 }}>
  <button className="btn btn-sm btn-secondary" onClick={() => openEdit(pos)}> Edit</button>
  <button className="btn btn-sm btn-secondary" onClick={() => toggleStatus(pos)}>
  {pos.status === 'OPEN' ? ' Close' : ' Open'}
  </button>
  <button className="btn btn-sm btn-danger" onClick={() => handleDelete(pos.id)}> Remove</button>
  </div>
 </div>
 </div>
 ))}
 </div>
 )}

 <Modal open={modal} onClose={() => setModal(false)} title={editId ? 'Edit Position' : 'Create Position'}>
 <form onSubmit={handleSave} style={{ maxHeight: '70vh', overflowY: 'auto' }}>
 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
 <div className="form-group"><label className="form-label">Job Title *</label>
 <input className="form-input" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required /></div>
 <div className="form-group"><label className="form-label">Department</label>
 <input className="form-input" value={form.department} onChange={e => setForm({ ...form, department: e.target.value })} placeholder="e.g. Engineering" /></div>
 <div className="form-group"><label className="form-label">Location</label>
 <input className="form-input" value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} placeholder="e.g. Remote" /></div>
 <div className="form-group"><label className="form-label">Deadline *</label>
 <input type="datetime-local" className="form-input" value={form.deadline} onChange={e => setForm({ ...form, deadline: e.target.value })} required /></div>
 </div>

 <div className="form-group"><label className="form-label">Description *</label>
 <textarea className="form-input" rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} required /></div>
 <div className="form-group"><label className="form-label">Responsibilities</label>
 <textarea className="form-input" rows={3} value={form.responsibilities} onChange={e => setForm({ ...form, responsibilities: e.target.value })} placeholder="One per line" /></div>
 <div className="form-group"><label className="form-label">Requirements</label>
 <textarea className="form-input" rows={3} value={form.requirements} onChange={e => setForm({ ...form, requirements: e.target.value })} placeholder="One per line" /></div>
 <div className="form-group"><label className="form-label">Skills</label>
 <input className="form-input" value={form.skills} onChange={e => setForm({ ...form, skills: e.target.value })} placeholder="React, Node.js, Python" /></div>

 <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16, marginTop: 16 }}>
 <h4 style={{ marginBottom: 12 }}>Custom Application Questions</h4>
 {form.questions.map((q, i) => (
 <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
 <span style={{ fontSize: 13, color: 'var(--text-muted)', width: 20 }}>{i+1}.</span>
 <span style={{ flex: 1, fontSize: 14 }}>{q.questionText}</span>
 <span className="badge" style={{ fontSize: 11 }}>{q.type}</span>
 <button type="button" className="btn btn-sm btn-ghost" onClick={() => removeQuestion(i)}>✕</button>
 </div>
 ))}
 <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
 <input className="form-input" placeholder="Type your question..." value={newQ.questionText} onChange={e => setNewQ({ ...newQ, questionText: e.target.value })} style={{ flex: 1 }} />
 <select className="form-input" value={newQ.type} onChange={e => setNewQ({ ...newQ, type: e.target.value })} style={{ width: 120 }}>
 <option value="TEXT">Short Text</option>
 <option value="LONGTEXT">Long Text</option>
 <option value="LINK">Link</option>
 </select>
 <button type="button" className="btn btn-sm btn-secondary" onClick={addQuestion}>+ Add</button>
 </div>
 </div>

 <div className="modal-actions" style={{ marginTop: 20 }}>
 <button type="button" className="btn btn-secondary" onClick={() => setModal(false)}>Cancel</button>
 <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? ' Saving...' : editId ? ' Update' : '+ Create'}</button>
 </div>
 </form>
 </Modal>
 </div>
 );
}
