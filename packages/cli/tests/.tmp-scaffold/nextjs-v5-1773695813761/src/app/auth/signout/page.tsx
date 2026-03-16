import { signOut } from '../../../../auth.js';

export default function SignOutPage() {
  return (
    <main>
      <h1>Sign out</h1>
      <form
        action={async () => {
          'use server';
          await signOut({ redirectTo: '/' });
        }}
      >
        <button type="submit">Sign out</button>
      </form>
    </main>
  );
}
