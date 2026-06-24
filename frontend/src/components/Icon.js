export default function Icon({ name, size = 16, stroke = 1.8, className, style }) {
 const common = {
 width: size,
 height: size,
 viewBox: '0 0 24 24',
 fill: 'none',
 stroke: 'currentColor',
 strokeWidth: stroke,
 strokeLinecap: 'round',
 strokeLinejoin: 'round',
 className,
 style,
 'aria-hidden': true,
 };

 switch (name) {
 case 'dashboard':
 return <svg {...common}><path d="M3 13h8V3H3zM13 21h8v-6h-8zM13 3h8v8h-8zM3 21h8v-4H3z" /></svg>;
 case 'briefcase':
 return <svg {...common}><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>;
 case 'list':
 return <svg {...common}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>;
 case 'check-square':
 return <svg {...common}><rect x="3" y="3" width="18" height="18" rx="2" /><path d="m8 12 3 3 5-6" /></svg>;
 case 'calendar':
 return <svg {...common}><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M8 2v4M16 2v4M3 10h18" /></svg>;
 case 'shield':
 return <svg {...common}><path d="M12 3 4 7v5c0 5 3.5 8 8 9 4.5-1 8-4 8-9V7z" /></svg>;
 case 'student':
 return <svg {...common}><path d="m2 9 10-5 10 5-10 5z" /><path d="M6 11v4c0 2 3 4 6 4s6-2 6-4v-4" /></svg>;
 case 'login':
 return <svg {...common}><path d="M10 17 15 12 10 7" /><path d="M15 12H3" /><path d="M21 3v18" /></svg>;
 case 'logout':
 return <svg {...common}><path d="M10 17 15 12 10 7" /><path d="M15 12H3" /><path d="M21 4v16" /></svg>;
 case 'menu':
 return <svg {...common}><path d="M4 7h16M4 12h16M4 17h16" /></svg>;
 case 'close':
 return <svg {...common}><path d="m6 6 12 12M18 6 6 18" /></svg>;
 default:
 return <svg {...common}><circle cx="12" cy="12" r="9" /></svg>;
 }
}

