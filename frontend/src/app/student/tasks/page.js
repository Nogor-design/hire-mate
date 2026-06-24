'use client';
import { useState, useEffect } from 'react';
import api from '@/lib/api';
import Modal from '@/components/Modal';

export default function StudentTasks() {
 const [tasks, setTasks] = useState([]);
 const [loading, setLoading] = useState(true);
 const [submitModal, setSubmitModal] = useState(null);
 const [viewSubmission, setViewSubmission] = useState(null);
 const [link, setLink] = useState('');
 const [submitting, setSubmitting] = useState(false);

 const normalizeExternalUrl = (value) => {
 if (!value || typeof value !== 'string') return null;
 const trimmed = value.trim();
 if (!trimmed) return null;
 const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
 try {
 const parsed = new URL(withProtocol);
 if (!['http:', 'https:'].includes(parsed.protocol)) return null;
 const host = (parsed.hostname || '').toLowerCase();
 const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
 if (!isLocalHost && !host.includes('.')) return null;
 return parsed.toString();
 } catch {
 return null;
 }
 };

 useEffect(() => {
 api.getTasks().then(setTasks).catch(console.error).finally(() => setLoading(false));
 }, []);

 const handleSubmit = async (e) => {
 e.preventDefault();
 const normalizedLink = normalizeExternalUrl(link);
 if (!normalizedLink) {
 alert('Please enter a valid submission URL (example: https://github.com/your-repo)');
 return;
 }

 setSubmitting(true);
 try {
 await api.submitTask(submitModal.id, normalizedLink);
 const updated = await api.getTasks();
 setTasks(updated);
 setSubmitModal(null);
 setLink('');
 } catch (err) {
 alert(err.message);
 } finally {
 setSubmitting(false);
 }
 };

 return (
 <div className="animate-fade">
 <div className="page-header">
 <h1>My Tasks</h1>
 <p>View assigned tasks and submit your work</p>
 </div>

 {loading ? (
 <div>
 {[1, 2].map(i => <div key={i} className="skeleton" style={{ height: 120, marginBottom: 16 }} />)}
 </div>
 ) : tasks.length === 0 ? (
 <div className="card">
 <div className="empty-state">
 <div className="empty-icon"></div>
 <h3>No tasks assigned</h3>
 <p>Tasks will appear here once you are selected for the next round.</p>
 </div>
 </div>
 ) : (
 <div style={{ display: 'grid', gap: 16 }}>
 {tasks.map((task) => {
 const isPastDeadline = new Date() > new Date(task.deadline);
 const isSubmitted = !!task.mySubmission;
 const submissionUrl = isSubmitted ? normalizeExternalUrl(task.mySubmission.submissionLink) : null;

 return (
 <div key={task.id} className="card">
 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
 <div style={{ flex: 1 }}>
 <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 6 }}>{task.title}</h3>
 <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 12, lineHeight: 1.6 }}>{task.description}</p>
 <div style={{ display: 'flex', gap: 16, fontSize: 13, color: 'var(--text-muted)' }}>
 <span style={{ color: isPastDeadline ? 'var(--danger)' : 'var(--warning)' }}>
 {isPastDeadline ? 'Deadline passed' : `Due: ${new Date(task.deadline).toLocaleDateString()}`}
 </span>
 </div>
 </div>
 <div style={{ textAlign: 'right', marginLeft: 16 }}>
 {isSubmitted ? (
 <div>
 <span className="badge badge-success">Submitted</span>
 <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
 {new Date(task.mySubmission.submittedAt).toLocaleString()}
 </p>
 <button
 type="button"
 className="btn btn-ghost"
 style={{ fontSize: 13, padding: 0, minHeight: 'auto' }}
 onClick={() => setViewSubmission(task.mySubmission)}
 >
 View submission
 </button>
 {!submissionUrl && (
 <p style={{ fontSize: 12, color: 'var(--warning)', marginTop: 6 }}>
 Saved link is invalid. Update your submission.
 </p>
 )}
 </div>
 ) : isPastDeadline ? (
 <span className="badge badge-danger">Missed</span>
 ) : (
 <button className="btn btn-primary" onClick={() => setSubmitModal(task)}>
 Submit
 </button>
 )}
 </div>
 </div>
 </div>
 );
 })}
 </div>
 )}

 <Modal open={!!submitModal} onClose={() => setSubmitModal(null)} title="Submit Task">
 <form onSubmit={handleSubmit}>
 <div style={{ marginBottom: 16 }}>
 <h4 style={{ color: 'var(--text-primary)' }}>{submitModal?.title}</h4>
 <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
 Deadline: {submitModal && new Date(submitModal.deadline).toLocaleString()}
 </p>
 </div>
 <div className="form-group">
 <label className="form-label">Submission Link</label>
 <input
 type="url"
 className="form-input"
 placeholder="https://github.com/your-repo or Google Drive link"
 value={link}
 onChange={(e) => setLink(e.target.value)}
 autoComplete="off"
 required
 />
 <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
 Provide a full URL to your GitHub repo, Google Drive, or any accessible URL.
 </p>
 </div>
 <div className="modal-actions">
 <button type="button" className="btn btn-secondary" onClick={() => setSubmitModal(null)}>Cancel</button>
 <button type="submit" className="btn btn-primary" disabled={submitting}>
 {submitting ? 'Submitting...' : 'Submit'}
 </button>
 </div>
 </form>
 </Modal>

 <Modal open={!!viewSubmission} onClose={() => setViewSubmission(null)} title="Your Submission">
 <div style={{ display: 'grid', gap: 12 }}>
 <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
 Submitted at: {viewSubmission ? new Date(viewSubmission.submittedAt).toLocaleString() : '-'}
 </p>
 <div>
 <label className="form-label">Submission Link</label>
 <input className="form-input" value={viewSubmission?.submissionLink || ''} readOnly />
 </div>
 {viewSubmission && normalizeExternalUrl(viewSubmission.submissionLink) ? (
 <a href={normalizeExternalUrl(viewSubmission.submissionLink)} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
 Open submission
 </a>
 ) : (
 <p style={{ margin: 0, fontSize: 13, color: 'var(--danger)' }}>
 This saved submission is not a valid URL.
 </p>
 )}
 <button type="button" className="btn btn-secondary" onClick={() => setViewSubmission(null)}>Close</button>
 </div>
 </Modal>
 </div>
 );
}
