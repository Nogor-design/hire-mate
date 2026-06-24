'use client';
import { useState, useEffect } from 'react';
import api from '@/lib/api';
import Modal from '@/components/Modal';
import StatusBadge from '@/components/StatusBadge';
import CalendarView from '@/components/CalendarView';

function toDateTimeLocal(value) {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

export default function AdminInterviewsPage() {
  const [interviews, setInterviews] = useState([]);
  const [positions, setPositions] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState('');
  const [rescheduleModal, setRescheduleModal] = useState(null);
  const [newScheduleAt, setNewScheduleAt] = useState('');
  const [form, setForm] = useState({ studentId: '', scheduledAt: '', duration: 30, jobId: '' });

  const refreshInterviews = async () => {
    const updated = await api.getInterviews();
    setInterviews(updated);
  };

  useEffect(() => {
    Promise.all([api.getInterviews(), api.getAllPositions(), api.getApplications()])
      .then(([i, p, a]) => {
        setInterviews(i);
        setPositions(p);
        setApplications(a);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSchedule = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createInterview(form);
      await refreshInterviews();
      setModal(false);
      setForm({ studentId: '', scheduledAt: '', duration: 30, jobId: '' });
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openAcceptModal = (interview) => {
    setRescheduleModal(interview);
    setNewScheduleAt(toDateTimeLocal(interview.scheduledAt));
  };

  const handleAcceptReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleModal?.id || !newScheduleAt) return;
    setActionLoadingId(rescheduleModal.id);
    try {
      await api.rescheduleInterview(rescheduleModal.id, newScheduleAt);
      await refreshInterviews();
      setRescheduleModal(null);
      setNewScheduleAt('');
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoadingId('');
    }
  };

  const handleKeepCurrent = async (interviewId) => {
    setActionLoadingId(interviewId);
    try {
      await api.updateInterviewStatus(interviewId, 'SCHEDULED');
      await refreshInterviews();
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoadingId('');
    }
  };

  const eligibleStudents = form.jobId
    ? applications.filter((a) => a.jobId === form.jobId).map((a) => a.student)
    : applications.map((a) => a.student);

  const uniqueStudents = eligibleStudents.filter((s, i, arr) => arr.findIndex((x) => x.id === s.id) === i);

  return (
    <div className="animate-fade">
      <div className="page-header page-header-split">
        <div className="page-header-content">
          <h1>Interviews</h1>
          <p>Schedule and manage candidate interviews</p>
        </div>
        <button className="btn btn-primary" onClick={() => setModal(true)}>+ Schedule Interview</button>
      </div>

      <CalendarView interviews={interviews} />

      <div style={{ marginTop: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 16 }}>All Interviews</h2>
        {loading ? (
          <div className="card"><div className="skeleton" style={{ height: 180 }} /></div>
        ) : interviews.length === 0 ? (
          <div className="card"><div className="empty-state"><div className="empty-icon"></div><h3>No interviews</h3></div></div>
        ) : (
          <div className="table-container">
            <table className="data-table interviews-table">
              <thead>
                <tr>
                  <th className="col-candidate">Candidate</th>
                  <th className="col-position">Position</th>
                  <th className="col-datetime">Date & Time</th>
                  <th className="col-duration">Duration</th>
                  <th className="col-status">Status</th>
                  <th className="col-meet">Meet</th>
                  <th style={{ minWidth: 220 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {interviews.map((iv) => (
                  <tr key={iv.id}>
                    <td className="col-candidate" style={{ fontWeight: 600 }}>{iv.student?.name}</td>
                    <td className="col-position" style={{ color: 'var(--text-muted)', fontSize: 13 }}>{iv.job?.title || '-'}</td>
                    <td className="col-datetime">{new Date(iv.scheduledAt).toLocaleString()}</td>
                    <td className="col-duration">{iv.duration} min</td>
                    <td className="col-status"><StatusBadge status={iv.status} /></td>
                    <td className="col-meet">
                      {iv.meetLink ? (
                        <a href={iv.meetLink} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-secondary">Join</a>
                      ) : '-'}
                    </td>
                    <td>
                      {iv.status === 'RESCHEDULE_REQUESTED' ? (
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => openAcceptModal(iv)}
                            disabled={actionLoadingId === iv.id}
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            onClick={() => handleKeepCurrent(iv.id)}
                            disabled={actionLoadingId === iv.id}
                          >
                            Keep Current
                          </button>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modal} onClose={() => setModal(false)} title="Schedule Interview">
        <form onSubmit={handleSchedule}>
          <div className="form-group"><label className="form-label">Position (optional)</label>
            <select className="form-input" value={form.jobId} onChange={(e) => setForm({ ...form, jobId: e.target.value, studentId: '' })}>
              <option value="">All Positions</option>
              {positions.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </div>
          <div className="form-group"><label className="form-label">Candidate *</label>
            <select className="form-input" value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} required>
              <option value="">Select candidate</option>
              {uniqueStudents.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.email})</option>)}
            </select>
          </div>
          <div className="form-group"><label className="form-label">Date & Time *</label>
            <input type="datetime-local" className="form-input" value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} required />
          </div>
          <div className="form-group"><label className="form-label">Duration (minutes)</label>
            <input type="number" className="form-input" value={form.duration} onChange={(e) => setForm({ ...form, duration: parseInt(e.target.value, 10) || 30 })} />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Scheduling...' : 'Schedule'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!rescheduleModal} onClose={() => setRescheduleModal(null)} title="Accept Reschedule Request">
        <form onSubmit={handleAcceptReschedule}>
          <div className="form-group">
            <label className="form-label">New Date & Time *</label>
            <input
              type="datetime-local"
              className="form-input"
              value={newScheduleAt}
              onChange={(e) => setNewScheduleAt(e.target.value)}
              required
            />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setRescheduleModal(null)}>Cancel</button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!newScheduleAt || actionLoadingId === rescheduleModal?.id}
            >
              {actionLoadingId === rescheduleModal?.id ? 'Saving...' : 'Confirm Reschedule'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
