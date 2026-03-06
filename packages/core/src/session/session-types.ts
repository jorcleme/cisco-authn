// @cisco/authkit-core — session type definitions

export interface TokenSet {
  accessToken: string;
  refreshToken?: string;
  idToken?: string;
  expiresAt: number; // Unix ms
  scope?: string;
}

export interface CiscoUser {
  sub: string;
  email: string;
  name?: string;
  groups?: string[];
  ciscoCec?: string; // Cisco CEC ID (Okta/Duo claim)
}

export interface CiscoSession {
  user: CiscoUser;
  accessToken: string;
  expiresAt: number;
  refreshToken?: string;
  idToken?: string;
}
