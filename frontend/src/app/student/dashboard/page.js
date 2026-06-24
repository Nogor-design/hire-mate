'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import api, { getUser } from '@/lib/api';
import StatusBadge from '@/components/StatusBadge';
import Icon from '@/components/Icon';

export default function StudentDashboard() {
  const router = useRouter();
  const [applications, setApplications] = useState([]);
  const [interviews, setInterviews] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const user = getUser();

  useEffect(() => {
    Promise.all([api.getApplications(), api.getInterviews(), api.getTasks()])
      .then(([a, i, t]) => {
        setApplications(a);
        setInterviews(i);
        setTasks(t);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const upcomingInterview = interviews.find((i) => new Date(i.scheduledAt) > new Date() && i.status === 'SCHEDULED');
  const pendingTasks = tasks.filter((t) => !t.mySubmission);

  if (loading) {
    return (
      <div className="animate-fade">
        <div className="page-header"><h1>Dashboard</h1></div>
        <div className="stats-grid">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 120 }} />)}</div>
      </div>
    );
  }

  return (
    <div className="animate-fade">
      <div className="page-header">
        <h1>Welcome back, {user?.name || 'Student'}</h1>
        <p>Here&apos;s your overview</p>
      </div>

      <div className="stats-grid">
        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => router.push('/student/applications')}>
          <div className="stat-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
            <Icon name="list" size={18} />
          </div>
          <div className="stat-value">{applications.length}</div>
          <div className="stat-label">Applications</div>
        </div>

        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => router.push('/student/tasks')}>
          <div className="stat-icon" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
            <Icon name="check-square" size={18} />
          </div>
          <div className="stat-value">{pendingTasks.length}</div>
          <div className="stat-label">Pending Tasks</div>
        </div>

        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => router.push('/student/interviews')}>
          <div className="stat-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
            <Icon name="calendar" size={18} />
          </div>
          <div className="stat-label" style={{ marginBottom: 4 }}>Next Interview</div>
          {upcomingInterview ? (
            <div style={{ fontSize: 14, fontWeight: 600 }}>{new Date(upcomingInterview.scheduledAt).toLocaleDateString()}</div>
          ) : <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>None</span>}
        </div>

        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => router.push('/student/careers')}>
          <div className="stat-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
            <Icon name="briefcase" size={18} />
          </div>
          <div className="stat-label">Browse Positions</div>
          <div style={{ fontSize: 13, color: 'var(--accent)', marginTop: 4 }}>View openings →</div>
        </div>
      </div>

      {applications.length > 0 && (
        <div style={{ marginTop: 28 }}>
          <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 16 }}>My Applications</h2>
          <div style={{ display: 'grid', gap: 12 }}>
            {applications.slice(0, 5).map((app) => (
              <div key={app.id} className="card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>{app.job?.title || 'Position'}</h3>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                      <StatusBadge status={app.status} />
                    </div>
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{new Date(app.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
