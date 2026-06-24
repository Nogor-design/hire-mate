'use client';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import api from '@/lib/api';
import StatusBadge from '@/components/StatusBadge';
import AgentPipeline from '@/components/AgentPipeline';

export default function StudentApplicationDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    api
      .getApplication(id)
      .then(setApp)
      .catch(() => setApp(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="animate-fade"><div className="skeleton" style={{ height: 300 }} /></div>;
  if (!app) {
    return (
      <div className="animate-fade">
        <div className="card"><p>Application not found.</p><button className="btn btn-secondary" onClick={() => router.push('/student/applications')}>Back</button></div>
      </div>
    );
  }

  const questions = Array.isArray(app.aiScreeningQuestions) ? app.aiScreeningQuestions : [];
  const needsScreening = app.status === 'SELECTED_FOR_TASK' && !app.screeningAnswers && questions.length > 0;
  const screeningDone = !!app.screeningAnswers;

  const handleScreeningSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !needsScreening) return;
    setSubmitting(true);
    setResult(null);
    try {
      const res = await api.submitScreeningAnswers(id, answers);
      setApp(res.application);
      setResult(res);
    } catch (err) {
      setResult({ error: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="animate-fade">
      <button className="btn btn-ghost" onClick={() => router.push('/student/applications')} style={{ marginBottom: 16 }}>
        ← Back
      </button>

      <div className="card" style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>{app.job?.title || 'Position'}</h1>
            <StatusBadge status={app.status} />
          </div>
        </div>
        <div style={{ fontSize: 14, color: 'var(--text-muted)', marginTop: 12 }}>
          Applied: {new Date(app.createdAt).toLocaleDateString()}
        </div>
      </div>

      {/* Agent Pipeline */}
      {app.agentSteps && app.agentSteps.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <AgentPipeline agentSteps={app.agentSteps} evaluationTimeSeconds={app.evaluationTimeSeconds} />
        </div>
      )}

      {/* Agent Pipeline */}
      {app.agentSteps && app.agentSteps.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <AgentPipeline agentSteps={app.agentSteps} evaluationTimeSeconds={app.evaluationTimeSeconds} />
        </div>
      )}

      {needsScreening && (
        <div className="card">
          <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>Screening Test</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 20 }}>
            Please answer the following questions. Your responses will be evaluated by our AI, and high scorers will be scheduled for an HR interview.
          </p>

          {result?.error && (
            <div style={{ padding: 12, background: 'var(--danger-bg)', borderRadius: 8, marginBottom: 16, color: 'var(--danger)' }}>
              {result.error}
            </div>
          )}

          {result && !result.error && (
            <div
              style={{
                padding: 16,
                background: result.passed ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                borderRadius: 12,
                marginBottom: 20,
                border: `1px solid ${result.passed ? 'var(--success)' : 'var(--warning)'}`,
              }}
            >
              <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>
                {result.passed ? '✅ Passed — Interview Scheduled' : 'Screening Complete'}
              </h3>
              <p style={{ marginBottom: 8 }}>Score: {result.screeningScore}/100</p>
              {result.passed ? (
                <p style={{ color: 'var(--text-secondary)' }}>
                  Check your email for interview details. You can also view your scheduled interview in{' '}
                  <a href="/student/interviews" style={{ color: 'var(--primary)' }}>My Interviews</a>.
                </p>
              ) : (
                <p style={{ color: 'var(--text-secondary)' }}>Thank you for completing the screening. We encourage you to apply for other positions.</p>
              )}
            </div>
          )}

          <form onSubmit={handleScreeningSubmit}>
            {questions.map((q, i) => (
              <div key={i} className="form-group" style={{ marginBottom: 20 }}>
                <label className="form-label">
                  {i + 1}. {typeof q === 'string' ? q : q.questionText || q}
                </label>
                <textarea
                  className="form-input"
                  rows={4}
                  value={answers[i] ?? answers[`q${i}`] ?? ''}
                  onChange={(e) => setAnswers({ ...answers, [i]: e.target.value })}
                  placeholder="Type your answer..."
                  required
                />
              </div>
            ))}
            <div style={{ display: 'flex', gap: 12, marginTop: 24 }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit Screening Answers'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => router.push('/student/applications')}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {screeningDone && (
        <div className="card">
          <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>Screening Result</h3>
          <p>Score: {app.screeningScore ?? '—'}/100</p>
          <p>Recommendation: {app.screeningRecommendation ?? '—'}</p>
          {app.status === 'INTERVIEW_SCHEDULED' && (
            <a href="/student/interviews" className="btn btn-primary" style={{ marginTop: 12, display: 'inline-block' }}>
              View My Interviews
            </a>
          )}
        </div>
      )}

      {app.status === 'SELECTED_FOR_TASK' && questions.length === 0 && !screeningDone && (
        <div className="card">
          <p style={{ color: 'var(--text-muted)' }}>Screening questions for this application are not yet available. Please check back later or contact support.</p>
        </div>
      )}
    </div>
  );
}
