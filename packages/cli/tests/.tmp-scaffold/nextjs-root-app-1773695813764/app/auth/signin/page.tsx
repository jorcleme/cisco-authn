import { signIn } from '../../../../auth.js';

export default function SignInPage() {
  return (
    <main>
      <h1>Sign in</h1>
      <form
        action={async () => {
          'use server';
          await signIn('cisco', { redirectTo: '/dashboard' });
        }}
      >
        <button type="submit">Sign in with Cisco SSO</button>
      </form>
    </main>
  );
}
