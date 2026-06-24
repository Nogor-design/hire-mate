'use client';
export default function Modal({ open, onClose, title, children }) {
 if (!open) return null;
 return (
 <div className="modal-backdrop" onClick={onClose}>
 <div className="modal-content animate-slide" onClick={(e) => e.stopPropagation()}>
 <div className="modal-header">
 <h2>{title}</h2>
 <button className="modal-close" onClick={onClose}>&times;</button>
 </div>
 {children}
 </div>
 </div>
 );
}
