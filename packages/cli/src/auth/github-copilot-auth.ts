/**
 * GitHub Copilot Device Authorization Flow
 *
 * Implements the OAuth device flow to obtain a GitHub access token, then
 * exchanges it for a GitHub Copilot bearer token.
 *
 * Flow:
 *   1. POST /login/device/code  → { device_code, user_code, verification_uri, interval, expires_in }
 *   2. Display `user_code` + `verification_uri` to the user
 *   3. Poll POST /login/oauth/access_token until authorized or expired
 *   4. Exchange GitHub token for Copilot token via the internal Copilot API
 *
 * References:
 *   - https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow
 *   - GitHub Copilot internal token endpoint (used by VS Code, JetBrains extensions)
 */

/** VS Code extension's OAuth client ID — same scopes as first-party Copilot clients. */
const GITHUB_CLIENT_ID = 'Iv1.b507a08c87ecfe98';

const GITHUB_DEVICE_CODE_URL = 'https://github.com/login/device/code';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const COPILOT_TOKEN_URL = 'https://api.github.com/copilot_internal/v2/token';

/** Scopes required for GitHub Copilot API access. */
const REQUIRED_SCOPES = 'read:user';

export interface DeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  /** Seconds until device_code expires (typically 899). */
  expires_in: number;
  /** Seconds between polling attempts (typically 5). */
  interval: number;
}

export interface GitHubAccessTokenResponse {
  access_token: string;
  token_type: string;
  scope: string;
}

export interface GitHubUserResponse {
  login: string;
}

export interface CopilotTokenResponse {
  token: string;
  expires_at: number;
  /** Endpoints available to this token. */
  endpoints?: {
    api?: string;
    'origin-tracker'?: string;
    proxy?: string;
    telemetry?: string;
  };
  error_details?: {
    message: string;
    url: string;
    notification_id: string;
    title: string;
  };
}

/** Error codes GitHub returns while device code authorization is pending. */
type PollErrorCode =
  | 'authorization_pending'   // Still waiting — keep polling
  | 'slow_down'               // Polling too fast — increase interval
  | 'expired_token'           // Device code expired — abort
  | 'access_denied';          // User denied — abort

interface PollErrorResponse {
  error: PollErrorCode;
  error_description?: string;
}

export class CopilotAuthError extends Error {
  constructor(
    message: string,
    public readonly code:
      | 'DEVICE_CODE_FAILED'
      | 'POLL_EXPIRED'
      | 'ACCESS_DENIED'
      | 'TOKEN_EXCHANGE_FAILED'
      | 'NO_SUBSCRIPTION'
      | 'INVALID_ACCOUNT',
  ) {
    super(message);
    this.name = 'CopilotAuthError';
  }
}

/**
 * Step 1: Request a device code from GitHub.
 */
export async function requestDeviceCode(): Promise<DeviceCodeResponse> {
  const res = await fetch(GITHUB_DEVICE_CODE_URL, {
    method: 'POST',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: GITHUB_CLIENT_ID,
      scope: REQUIRED_SCOPES,
    }).toString(),
  });

  if (!res.ok) {
    throw new CopilotAuthError(
      `Failed to request device code: HTTP ${res.status}`,
      'DEVICE_CODE_FAILED',
    );
  }

  const data = (await res.json()) as DeviceCodeResponse;

  if (!data.device_code || !data.user_code) {
    throw new CopilotAuthError(
      'Invalid device code response from GitHub',
      'DEVICE_CODE_FAILED',
    );
  }

  return data;
}

/**
 * Step 2: Poll GitHub until the user authorizes (or it expires / is denied).
 *
 * @param deviceCode - The device_code from requestDeviceCode()
 * @param intervalSeconds - Initial polling interval (seconds)
 * @param expiresIn - Total seconds until device code expires
 * @param onWaiting - Optional callback invoked each poll cycle (useful for UI updates)
 * @returns GitHub OAuth access token string
 */
export async function pollForGitHubToken(
  deviceCode: string,
  intervalSeconds: number,
  expiresIn: number,
  onWaiting?: () => void,
): Promise<string> {
  const deadline = Date.now() + expiresIn * 1000;
  let pollInterval = intervalSeconds * 1000;

  while (Date.now() < deadline) {
    await sleep(pollInterval);
    onWaiting?.();

    const res = await fetch(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: GITHUB_CLIENT_ID,
        device_code: deviceCode,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      }).toString(),
    });

    if (!res.ok) {
      // Non-2xx means a hard failure, not a polling state
      throw new CopilotAuthError(
        `Token poll request failed: HTTP ${res.status}`,
        'DEVICE_CODE_FAILED',
      );
    }

    const data = (await res.json()) as GitHubAccessTokenResponse | PollErrorResponse;

    if ('access_token' in data && data.access_token) {
      return data.access_token;
    }

    const errorData = data as PollErrorResponse;

    switch (errorData.error) {
      case 'authorization_pending':
        // Normal — keep polling at current interval
        break;

      case 'slow_down':
        // GitHub asks us to back off; add 5 seconds to the interval permanently
        pollInterval += 5000;
        break;

      case 'expired_token':
        throw new CopilotAuthError(
          'Device code expired. Please run the command again.',
          'POLL_EXPIRED',
        );

      case 'access_denied':
        throw new CopilotAuthError(
          'GitHub authorization was denied.',
          'ACCESS_DENIED',
        );

      default:
        // Unknown error — keep polling (defensive)
        break;
    }
  }

  throw new CopilotAuthError(
    'Timed out waiting for GitHub authorization.',
    'POLL_EXPIRED',
  );
}

/**
 * Step 3: Exchange a GitHub OAuth access token for a GitHub Copilot bearer token.
 *
 * @param githubToken - GitHub OAuth access_token from pollForGitHubToken()
 * @returns Full CopilotTokenResponse including token + expiry
 */
export async function exchangeForCopilotToken(
  githubToken: string,
): Promise<CopilotTokenResponse> {
  const res = await fetch(COPILOT_TOKEN_URL, {
    method: 'GET',
    headers: {
      'Authorization': `token ${githubToken}`,
      'Accept': 'application/json',
      'Editor-Version': 'vscode/1.99.0',
      'Editor-Plugin-Version': 'copilot/1.234.0',
      'User-Agent': 'create-cisco-authn/0.1.0',
    },
  });

  if (res.status === 401) {
    throw new CopilotAuthError(
      'GitHub token is invalid or expired. Please re-authenticate.',
      'TOKEN_EXCHANGE_FAILED',
    );
  }

  if (res.status === 403) {
    throw new CopilotAuthError(
      'This GitHub account does not have an active GitHub Copilot subscription. ' +
        'Contact your Cisco GitHub Enterprise admin to request a license.',
      'NO_SUBSCRIPTION',
    );
  }

  if (!res.ok) {
    throw new CopilotAuthError(
      `Copilot token exchange failed: HTTP ${res.status}`,
      'TOKEN_EXCHANGE_FAILED',
    );
  }

  const data = (await res.json()) as CopilotTokenResponse;

  if (!data.token) {
    throw new CopilotAuthError(
      'Copilot token response missing token field.',
      'TOKEN_EXCHANGE_FAILED',
    );
  }

  return data;
}

export async function fetchGitHubLogin(githubToken: string): Promise<string> {
  const res = await fetch('https://api.github.com/user', {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${githubToken}`,
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'create-cisco-authn/0.1.0',
    },
  });

  if (!res.ok) {
    throw new CopilotAuthError(
      `Failed to fetch GitHub user: HTTP ${res.status}`,
      'TOKEN_EXCHANGE_FAILED',
    );
  }

  const data = (await res.json()) as GitHubUserResponse;

  if (!data.login) {
    throw new CopilotAuthError(
      'GitHub user response missing login field.',
      'TOKEN_EXCHANGE_FAILED',
    );
  }

  return data.login;
}

export function isCiscoGitHubLogin(login: string): boolean {
  return /^[a-z0-9-]+_cisco$/i.test(login);
}

/**
 * High-level helper: run the full device auth flow end-to-end.
 *
 * Callers should display `onDeviceCode` info to the user, then this function
 * handles polling and token exchange automatically.
 *
 * @returns The Copilot bearer token and its expiry timestamp (Unix seconds)
 */
export async function runCopilotDeviceAuth(options: {
  onDeviceCode: (code: DeviceCodeResponse) => void;
  onWaiting?: () => void;
}): Promise<{ token: string; expiresAt: number; githubToken: string; githubLogin: string }> {
  const deviceCodeResponse = await requestDeviceCode();
  options.onDeviceCode(deviceCodeResponse);

  const githubToken = await pollForGitHubToken(
    deviceCodeResponse.device_code,
    deviceCodeResponse.interval,
    deviceCodeResponse.expires_in,
    options.onWaiting,
  );

  const githubLogin = await fetchGitHubLogin(githubToken);

  if (!isCiscoGitHubLogin(githubLogin)) {
    throw new CopilotAuthError(
      `Expected a Cisco GitHub account ending in _cisco, but authenticated as ${githubLogin}.`,
      'INVALID_ACCOUNT',
    );
  }

  const copilotToken = await exchangeForCopilotToken(githubToken);

  return {
    token: copilotToken.token,
    expiresAt: copilotToken.expires_at,
    githubToken,
    githubLogin,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
