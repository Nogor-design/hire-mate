export default function StatusBadge({ status }) {
 const map = {
 PENDING: { label: 'Pending', cls: 'badge-pending' },
 AI_REVIEWED: { label: 'AI Reviewed', cls: 'badge-info' },
 SELECTED_FOR_TASK: { label: 'Selected', cls: 'badge-success' },
 TASK_SUBMITTED: { label: 'Task Done', cls: 'badge-accent' },
 INTERVIEW_SCHEDULED: { label: 'Interview', cls: 'badge-info' },
 HIRED: { label: 'Hired', cls: 'badge-success' },
 REJECTED: { label: 'Rejected', cls: 'badge-danger' },
 SCHEDULED: { label: 'Scheduled', cls: 'badge-info' },
 RESCHEDULE_REQUESTED: { label: 'Reschedule Req.', cls: 'badge-pending' },
 RESCHEDULED: { label: 'Rescheduled', cls: 'badge-accent' },
 COMPLETED: { label: 'Completed', cls: 'badge-success' },
 CANCELLED: { label: 'Cancelled', cls: 'badge-danger' },
 };

 const { label, cls } = map[status] || { label: status, cls: 'badge-pending' };

 return <span className={`badge ${cls}`}>{label}</span>;
}
