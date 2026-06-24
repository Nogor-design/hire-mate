import { redirect } from 'next/navigation';

function normalizeRedirect(value) {
 if (!value || typeof value !== 'string') return '/admin/dashboard';
 if (!value.startsWith('/')) return '/admin/dashboard';
 if (value.startsWith('/sign-in') || value.startsWith('/login')) return '/admin/dashboard';
 return value;
}

export default async function SignInPage({ searchParams }) {
 const params = await searchParams;
 const nextPath = normalizeRedirect(params?.redirect);
 const target = nextPath.startsWith('/student')
 ? `/login/student?redirect=${encodeURIComponent(nextPath)}`
 : `/login/admin?redirect=${encodeURIComponent(nextPath)}`;

 redirect(target);
}
