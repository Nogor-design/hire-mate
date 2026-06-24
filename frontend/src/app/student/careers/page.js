'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import Icon from '@/components/Icon';

export default function StudentCareersPage() {
 const router = useRouter();
 const [positions, setPositions] = useState([]);
 const [loading, setLoading] = useState(true);
 const [filter, setFilter] = useState('');

 useEffect(() => {
 api.getPositions('OPEN').then(setPositions).catch(console.error).finally(() => setLoading(false));
 }, []);

 const normalizeDepartment = (value) => {
 const normalized = (value || '').trim().toLowerCase();
 if (!normalized) return '';
 return normalized === 'all' ? 'ai' : normalized;
 };
 const getDepartmentLabel = (value) => {
 if (value === 'ai') return 'AI';
 return value.charAt(0).toUpperCase() + value.slice(1);
 };
 const departments = [...new Set(positions.map((p) => normalizeDepartment(p.department)).filter(Boolean))];
 const filtered = filter ? positions.filter((p) => normalizeDepartment(p.department) === filter) : positions;

 return (
 <div className="animate-fade">
 <div className="page-header">
 <div>
 <h1>Open Positions</h1>
 <p>Browse available job openings and apply</p>
 </div>
 </div>

 {departments.length > 0 && (
 <div style={{ display: 'flex', gap: 8, marginBottom: 24, flexWrap: 'wrap' }}>
 <button className={`btn btn-sm ${!filter ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFilter('')}>All</button>
 {departments.map((d) => (
 <button key={d} className={`btn btn-sm ${filter === d ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFilter(d)}>{getDepartmentLabel(d)}</button>
 ))}
 </div>
 )}

 {loading ? (
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 20 }}>
 {[1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 220 }} />)}
 </div>
 ) : filtered.length === 0 ? (
 <div className="card">
 <div className="empty-state">
 <div className="empty-icon"></div>
 <h3>No open positions</h3>
 <p>Check back later for new opportunities.</p>
 </div>
 </div>
 ) : (
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 20 }}>
 {filtered.map((pos) => {
 const daysLeft = Math.ceil((new Date(pos.deadline) - new Date()) / (1000 * 60 * 60 * 24));
 const skills = (pos.skills || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4);
 const shortDescription = (pos.description || '').trim() || 'No description provided.';

 return (
 <div
 key={pos.id}
 className="card"
 style={{ cursor: 'pointer', transition: 'transform 0.2s, box-shadow 0.2s', display: 'flex', flexDirection: 'column', minHeight: 260 }}
 onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = '0 12px 40px rgba(99, 102, 241, 0.15)'; }}
 onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = ''; }}
 onClick={() => router.push(`/student/careers/${pos.id}`)}
 >
 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
 <div style={{ width: 48, height: 48, borderRadius: 12, background: 'linear-gradient(135deg, #22C55E, #8b5cf6)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
 <Icon name="briefcase" size={20} />
 </div>
 <span className={`badge ${daysLeft > 7 ? 'badge-success' : daysLeft > 0 ? 'badge-warning' : 'badge-danger'}`}>
 {daysLeft > 0 ? `${daysLeft} days left` : 'Closed'}
 </span>
 </div>

 <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>{pos.title}</h3>
 <div style={{ display: 'flex', gap: 12, fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
 {normalizeDepartment(pos.department) && <span>{getDepartmentLabel(normalizeDepartment(pos.department))}</span>}
 {pos.location && <span>{pos.location}</span>}
 </div>

 <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 16 }}>
 {shortDescription.slice(0, 150)}{shortDescription.length > 150 ? '...' : ''}
 </p>

 <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', minHeight: 28, marginBottom: 16 }}>
 {skills.length > 0 ? skills.map((s, i) => (
 <span key={i} style={{ background: 'var(--accent-soft)', color: 'var(--accent)', padding: '3px 10px', borderRadius: 12, fontSize: 12, fontWeight: 500 }}>{s}</span>
 )) : (
 <span style={{ background: 'var(--surface)', color: 'var(--text-muted)', padding: '3px 10px', borderRadius: 12, fontSize: 12, fontWeight: 500 }}>No skills listed</span>
 )}
 </div>

 <button className="btn btn-primary btn-sm" style={{ width: '100%', justifyContent: 'center', marginTop: 'auto' }}>
 View & Apply →
 </button>
 </div>
 );
 })}
 </div>
 )}
 </div>
 );
}
