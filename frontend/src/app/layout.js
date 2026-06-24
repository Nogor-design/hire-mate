import './globals.css';

export const metadata = {
 title: 'HireMate — AI Hiring Platform',
 description: 'AI-Powered Multi-Agent Recruitment Platform',
};

export default function RootLayout({ children }) {
 return (
 <html lang="en">
 <body>{children}</body>
 </html>
 );
}
