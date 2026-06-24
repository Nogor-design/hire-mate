'use client';

export default function CalendarView({ interviews = [], onEventClick }) {
 const now = new Date();
 const year = now.getFullYear();
 const month = now.getMonth();

 const daysInMonth = new Date(year, month + 1, 0).getDate();
 const startDay = new Date(year, month, 1).getDay();
 const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

 const map = {};
 interviews.forEach((iv) => {
  const d = new Date(iv.scheduledAt).getDate();
  const m = new Date(iv.scheduledAt).getMonth();
  const y = new Date(iv.scheduledAt).getFullYear();
  if (y === year && m === month) {
   if (!map[d]) map[d] = [];
   map[d].push(iv);
  }
 });
 const interviewsByDay = map;

 const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
 const monthName = new Date(year, month).toLocaleString('default', { month: 'long' });
 const today = now.getDate();

 return (
  <div>
   <h3 style={{ marginBottom: 16, fontSize: 18, fontWeight: 700 }}>
    {monthName} {year}
   </h3>

   <div className="calendar-scroll">
    <div className="calendar-grid">
     {weekdays.map((d) => (
      <div key={d} className="calendar-header-cell">{d}</div>
     ))}

     {Array.from({ length: startDay }).map((_, i) => (
      <div key={`empty-${i}`} />
     ))}

     {days.map((day) => (
      <div key={day} className={`calendar-cell ${day === today ? 'today' : ''}`}>
       <div className="day-number">{day}</div>
       {(interviewsByDay[day] || []).map((iv) => (
        <div
         key={iv.id}
         className="calendar-event"
         onClick={() => onEventClick?.(iv)}
        >
         {new Date(iv.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
         {' '}{iv.student?.name || 'Interview'}
        </div>
       ))}
      </div>
     ))}
    </div>
   </div>
  </div>
 );
}
