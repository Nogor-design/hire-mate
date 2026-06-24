'use client';
import { useEffect, useState } from 'react';

const AGENT_META = {
  orchestrator:         { emoji: '🎯', label: 'Orchestrator' },
  resume_analyzer:      { emoji: '📄', label: 'Resume Analyzer' },
  screening_evaluator:  { emoji: '🔍', label: 'Screening Evaluator' },
  task_grader:          { emoji: '📝', label: 'Task Grader' },
  final_judge:          { emoji: '⚖️', label: 'Final Judge' },
};

function formatTimestamp(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function AgentPipeline({ agentSteps, evaluationTimeSeconds }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // trigger fade-in after mount
    const t = setTimeout(() => setMounted(true), 50);
    return () => clearTimeout(t);
  }, []);

  if (!agentSteps || agentSteps.length === 0) {
    return (
      <div style={styles.card}>
        <p style={{ color: 'var(--text-muted)', fontSize: 14, textAlign: 'center', padding: 24 }}>
          No agent activity recorded
        </p>
      </div>
    );
  }

  return (
    <div style={styles.card}>
      {/* Keyframes injected once */}
      <style>{`
        @keyframes agentStepFadeIn {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* Header */}
      <div style={styles.header}>
        <h3 style={styles.title}>🤖 Agent Pipeline</h3>
        {evaluationTimeSeconds != null && (
          <span style={styles.badge}>{evaluationTimeSeconds}s</span>
        )}
      </div>

      {/* Timeline */}
      <div style={styles.timeline}>
        {agentSteps.map((step, i) => {
          const meta = AGENT_META[step.agent] || { emoji: '🔹', label: step.agent };
          const isLast = i === agentSteps.length - 1;

          return (
            <div
              key={i}
              style={{
                ...styles.step,
                opacity: mounted ? 1 : 0,
                animation: mounted ? `agentStepFadeIn 0.4s ease ${i * 0.12}s both` : 'none',
              }}
            >
              {/* Left column: dot + connector line */}
              <div style={styles.stepLeft}>
                <div style={{
                  ...styles.dot,
                  background: step.status === 'complete' ? 'var(--success)' : 'var(--text-muted)',
                  boxShadow: step.status === 'complete' ? '0 0 8px rgba(34,197,94,0.4)' : 'none',
                }} />
                {!isLast && <div style={styles.connector} />}
              </div>

              {/* Right column: content */}
              <div style={styles.stepContent}>
                <div style={styles.stepHeader}>
                  <span style={styles.emoji}>{meta.emoji}</span>
                  <span style={styles.agentName}>{meta.label}</span>
                  {step.timestamp && (
                    <span style={styles.timestamp}>{formatTimestamp(step.timestamp)}</span>
                  )}
                </div>
                <p style={styles.action}>{step.action}</p>
                {step.detail && <p style={styles.detail}>{step.detail}</p>}
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div style={styles.footer}>
        Powered by Band Platform · NVIDIA Nemotron 550B
      </div>
    </div>
  );
}

const styles = {
  card: {
    background: 'var(--bg-card)',
    border: '1px solid var(--border)',
    borderRadius: 12,
    padding: 24,
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  title: {
    fontSize: 16,
    fontWeight: 600,
    color: 'var(--text-primary)',
    margin: 0,
  },
  badge: {
    fontSize: 12,
    fontWeight: 600,
    color: 'var(--accent)',
    background: 'var(--bg-tertiary)',
    border: '1px solid var(--border)',
    borderRadius: 20,
    padding: '4px 12px',
  },
  timeline: {
    position: 'relative',
  },
  step: {
    display: 'flex',
    gap: 14,
    position: 'relative',
  },
  stepLeft: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    width: 16,
    flexShrink: 0,
    paddingTop: 2,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: '50%',
    flexShrink: 0,
  },
  connector: {
    width: 2,
    flex: 1,
    background: 'var(--border)',
    marginTop: 4,
    marginBottom: 4,
    borderRadius: 1,
  },
  stepContent: {
    flex: 1,
    paddingBottom: 20,
  },
  stepHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  emoji: {
    fontSize: 15,
    lineHeight: 1,
  },
  agentName: {
    fontSize: 13,
    fontWeight: 600,
    color: 'var(--text-primary)',
  },
  timestamp: {
    fontSize: 11,
    color: 'var(--text-muted)',
    marginLeft: 'auto',
    fontFamily: 'monospace',
  },
  action: {
    fontSize: 14,
    fontWeight: 500,
    color: 'var(--text-secondary)',
    margin: '2px 0 0 0',
  },
  detail: {
    fontSize: 13,
    color: 'var(--text-muted)',
    margin: '4px 0 0 0',
    lineHeight: 1.5,
  },
  footer: {
    marginTop: 8,
    paddingTop: 16,
    borderTop: '1px solid var(--border)',
    fontSize: 11,
    color: 'var(--text-muted)',
    textAlign: 'center',
    letterSpacing: 0.3,
  },
};
