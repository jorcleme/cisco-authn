import { requireAuth } from '../../lib/server/auth-guard.js';

export default async function DashboardPage() {
  const session = await requireAuth();

  return (
    <main>
      <h1>Dashboard</h1>
      <p>Welcome, {session.user?.name ?? session.user?.email ?? 'Cisco user'}.</p>
      <pre>{JSON.stringify(session.user, null, 2)}</pre>
    </main>
  );
}
