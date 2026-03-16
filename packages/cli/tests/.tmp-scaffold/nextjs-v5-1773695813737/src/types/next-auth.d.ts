import type { DefaultSession } from 'next-auth';

declare module 'next-auth' {
  interface Session {
    accessToken?: string;
    idToken?: string;
    user?: (DefaultSession['user'] & {
      firstName?: string;
      lastName?: string;
      userName?: string;
      displayName?: string;
      memberOf?: string[];
      company?: string;
      telephoneNumber?: string;
      manager?: string;
      title?: string;
      groups?: string[];
    }) | null;
  }

  interface User {
    firstName?: string;
    lastName?: string;
    userName?: string;
    displayName?: string;
    memberOf?: string[];
    company?: string;
    telephoneNumber?: string;
    manager?: string;
    title?: string;
    groups?: string[];
  }
}

declare module '@auth/core/jwt' {
  interface JWT {
    accessToken?: string;
    idToken?: string;
    firstName?: string;
    lastName?: string;
    userName?: string;
    displayName?: string;
    memberOf?: string[];
    company?: string;
    telephoneNumber?: string;
    manager?: string;
    title?: string;
    groups?: string[];
  }
}
