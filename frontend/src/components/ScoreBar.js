export default function ScoreBar({ score }) {
 const cls = score >= 70 ? 'score-high' : score >= 40 ? 'score-medium' : 'score-low';
 return (
 <div className="score-bar">
 <span className={`score-value ${cls}`}>{score ?? '—'}</span>
 <div className="score-bar-track">
 <div className="score-bar-fill" style={{ width: `${score || 0}%` }} />
 </div>
 </div>
 );
}
