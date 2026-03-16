import type {} from './types/next-auth';
import NextAuth from 'next-auth';
import type { NextAuthConfig } from 'next-auth';
import { CiscoIdentity } from './lib/server/auth-flows/cisco-provider.js';

async function jwt({
  token,
  account,
  profile,
}: Parameters<NonNullable<NextAuthConfig['callbacks']>['jwt']>[0]) {
  if (account?.access_token) token.accessToken = account.access_token;
  if (account?.id_token) token.idToken = account.id_token;

  if (account?.provider === 'cisco' && profile) {
    const ciscoProfile = profile as {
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
    };

    token.firstName = ciscoProfile.firstName;
    token.lastName = ciscoProfile.lastName;
    token.userName = ciscoProfile.userName;
    token.displayName = ciscoProfile.displayName;
    token.memberOf = ciscoProfile.memberOf;
    token.company = ciscoProfile.company;
    token.telephoneNumber = ciscoProfile.telephoneNumber;
    token.manager = ciscoProfile.manager;
    token.title = ciscoProfile.title;
    token.groups = ciscoProfile.groups;
  }

  return token;
}

async function session({
  session,
  token,
}: Parameters<NonNullable<NextAuthConfig['callbacks']>['session']>[0]) {
  session.accessToken = token.accessToken as string | undefined;
  session.idToken = token.idToken as string | undefined;
  if (session.user) {
    session.user.firstName = token.firstName as string | undefined;
    session.user.lastName = token.lastName as string | undefined;
    session.user.userName = token.userName as string | undefined;
    session.user.displayName = token.displayName as string | undefined;
    session.user.memberOf = token.memberOf as string[] | undefined;
    session.user.company = token.company as string | undefined;
    session.user.telephoneNumber = token.telephoneNumber as string | undefined;
    session.user.manager = token.manager as string | undefined;
    session.user.title = token.title as string | undefined;
    session.user.groups = token.groups as string[] | undefined;
  }
  return session;
}

async function redirect({
  url,
  baseUrl,
}: Parameters<NonNullable<NextAuthConfig['callbacks']>['redirect']>[0]) {
  if (url.startsWith('/')) return `${baseUrl}${url}`;
  if (new URL(url).origin === baseUrl) return url;
  return baseUrl;
}

export const config = {
  providers: [CiscoIdentity() as unknown as NextAuthConfig['providers'][number]],
  session: { strategy: 'jwt' },
  callbacks: { jwt, session, redirect },
  trustHost: true,
} satisfies NextAuthConfig;

export const { handlers, signIn, signOut, auth } = NextAuth(config);
