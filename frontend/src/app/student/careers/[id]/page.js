'use client';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import api from '@/lib/api';

export default function JobDetailPage() {
 const { id } = useParams();
 const router = useRouter();
 const [job, setJob] = useState(null);
 const [loading, setLoading] = useState(true);
 const [showForm, setShowForm] = useState(false);
 const [answers, setAnswers] = useState({});
 const [portfolioUrl, setPortfolioUrl] = useState('');
 const [githubUrl, setGithubUrl] = useState('');
  const [resumeUrl, setResumeUrl] = useState('');
  const [resumeFile, setResumeFile] = useState(null);
  const [uploadingResume, setUploadingResume] = useState(false);
 const [submitting, setSubmitting] = useState(false);
 const [submitted, setSubmitted] = useState(false);
 const [error, setError] = useState('');

 useEffect(() => {
 api.getPosition(id).then(setJob).catch(console.error).finally(() => setLoading(false));
 }, [id]);

 const handleApply = async (e) => {
 e.preventDefault();
 setError('');
 if (uploadingResume) {
  setError('Please wait for resume upload to complete.');
  return;
 }
 if (!String(resumeUrl || '').trim()) {
  setError('Resume URL or uploaded resume document is required.');
  return;
 }
 const missingRequired = (job?.questions || [])
  .filter((q) => q.required !== false)
  .filter((q) => !String(answers[q.id] || '').trim());
 if (missingRequired.length > 0) {
  setError('Please answer all required application questions.');
  return;
 }
 setSubmitting(true);
 try {
 await api.createApplication({ jobId: id, answers, portfolioUrl, githubUrl, resumeUrl });
 setSubmitted(true);
 } catch (err) {
 setError(err.message);
 } finally {
 setSubmitting(false);
 }
 };

 const handleResumeFileChange = async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  setError('');
  setResumeFile(file);
  setUploadingResume(true);
  try {
   const uploaded = await api.uploadResume(file);
   if (uploaded?.url) setResumeUrl(uploaded.url);
  } catch (err) {
   setError(err.message || 'Failed to upload resume');
  } finally {
   setUploadingResume(false);
  }
 };

 const fileStatusText = uploadingResume
  ? 'Uploading resume...'
  : resumeFile
   ? `Selected: ${resumeFile.name}${resumeUrl ? ' (uploaded)' : ''}`
   : 'If you do not have a resume URL, upload your document here.';

 if (loading) return <div className="animate-fade"><div className="skeleton" style={{ height: 400 }} /></div>;
 if (!job) return <div className="card"><p>Position not found</p></div>;

 if (submitted) {
 return (
 <div className="animate-fade">
 <div className="card" style={{ textAlign: 'center', padding: 48 }}>
 <div style={{ fontSize: 64, marginBottom: 16 }}></div>
 <h2 style={{ marginBottom: 8 }}>Application Submitted!</h2>
 <p style={{ color: 'var(--text-secondary)', marginBottom: 24 }}>Your application for <strong>{job.title}</strong> has been received. Our AI is evaluating your application now.</p>
 <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
 <button className="btn btn-primary" onClick={() => router.push('/student/applications')}>View My Applications</button>
 <button className="btn btn-secondary" onClick={() => router.push('/student/careers')}>Browse More Jobs</button>
 </div>
 </div>
 </div>
 );
 }

 const daysLeft = Math.ceil((new Date(job.deadline) - new Date()) / (1000 * 60 * 60 * 24));
 const isClosed = daysLeft <= 0 || job.status !== 'OPEN';

 return (
 <div className="animate-fade">
 <button className="btn btn-ghost" onClick={() => router.back()} style={{ marginBottom: 16 }}>← Back to Positions</button>

 <div className="card" style={{ marginBottom: 24 }}>
 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
 <div>
 <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>{job.title}</h1>
 <div style={{ display: 'flex', gap: 16, fontSize: 14, color: 'var(--text-muted)' }}>
 {job.department && <span> {job.department}</span>}
 {job.location && <span> {job.location}</span>}
 <span> {isClosed ? 'Closed' : `${daysLeft} days left`}</span>
 </div>
 </div>
 {!isClosed && !showForm && (
 <button className="btn btn-primary" onClick={() => setShowForm(true)}> Apply Now</button>
 )}
 </div>

 {job.skills && (
 <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 24 }}>
 {job.skills.split(',').map((s, i) => (
 <span key={i} style={{ background: 'var(--accent-soft)', color: 'var(--accent)', padding: '4px 14px', borderRadius: 14, fontSize: 13, fontWeight: 500 }}>{s.trim()}</span>
 ))}
 </div>
 )}

 <div style={{ display: 'grid', gap: 24 }}>
 <div><h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}> Description</h3>
 <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{job.description}</p></div>

 {job.responsibilities && <div><h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}> Responsibilities</h3>
 <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{job.responsibilities}</p></div>}

 {job.requirements && <div><h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}> Requirements</h3>
 <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{job.requirements}</p></div>}
 </div>
 </div>

 {showForm && !isClosed && (
 <div className="card animate-fade" id="apply-form">
 <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 20 }}> Application Form</h2>

 {error && (
 <div style={{ background: 'var(--danger-soft)', color: 'var(--danger)', padding: '10px 16px', borderRadius: 8, marginBottom: 20, fontSize: 13 }}>{error}</div>
 )}

 <form onSubmit={handleApply}>
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 20 }}>
 <div className="form-group"><label className="form-label">Portfolio URL</label>
 <input className="form-input" placeholder="https://yourportfolio.com" value={portfolioUrl} onChange={e => setPortfolioUrl(e.target.value)} /></div>
 <div className="form-group"><label className="form-label">GitHub URL</label>
 <input className="form-input" placeholder="https://github.com/username" value={githubUrl} onChange={e => setGithubUrl(e.target.value)} /></div>
 <div className="form-group"><label className="form-label">Resume URL *</label>
 <input className="form-input" placeholder="Google Drive or Dropbox link" value={resumeUrl} onChange={e => setResumeUrl(e.target.value)} /></div>
 </div>
  <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 12, marginBottom: 20 }}>
   <div className="form-group">
    <label className="form-label">Resume Document (PDF, DOC, DOCX)</label>
    <label className={`file-upload ${uploadingResume ? 'is-uploading' : ''} ${resumeUrl ? 'is-uploaded' : ''}`}>
     <input
      className="file-upload-input"
      type="file"
      accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      onChange={handleResumeFileChange}
      disabled={uploadingResume}
     />
     <span className="file-upload-cta">{uploadingResume ? 'Uploading...' : 'Choose File'}</span>
     <span className="file-upload-name">{resumeFile ? resumeFile.name : 'No file selected'}</span>
    </label>
    <div className={`file-upload-help ${resumeUrl ? 'is-success' : ''}`}>{fileStatusText}</div>
   </div>
  </div>

  {job.questions?.length > 0 && (
  <div style={{ borderTop: '1px solid var(--border)', paddingTop: 20, marginBottom: 20 }}>
  <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Application Questions</h3>
  {job.questions.map((q, i) => (
  <div key={q.id} className="form-group">
  <label className="form-label">
  {i+1}. {q.questionText} {q.required && <span style={{ color: 'var(--danger)' }}>*</span>}
  </label>
 {q.type === 'LONGTEXT' ? (
 <textarea className="form-input" rows={4} value={answers[q.id] || ''} onChange={e => setAnswers({ ...answers, [q.id]: e.target.value })} required={q.required} />
 ) : (
 <input className="form-input" value={answers[q.id] || ''}
 placeholder={q.type === 'LINK' ? 'https://...' : 'Your answer'}
  onChange={e => setAnswers({ ...answers, [q.id]: e.target.value })} required={q.required} />
  )}
  </div>
  ))}
  </div>
  )}

  <div style={{ display: 'flex', gap: 12 }}>
  <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
  <button type="submit" className="btn btn-primary" disabled={submitting || uploadingResume}>
  {submitting ? ' Submitting & Running AI Evaluation...' : ' Submit Application'}
  </button>
  </div>
 </form>
 </div>
 )}
 </div>
 );
}
