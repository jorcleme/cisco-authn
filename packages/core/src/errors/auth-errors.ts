export class CiscoAuthError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly retryable: boolean = false,
    public readonly originalError?: Error,
  ) {
    super(message);
    this.name = 'CiscoAuthError';
  }
}

export class CiscoSessionError extends CiscoAuthError {
  constructor(
    code: string,
    message: string,
    public readonly sessionId?: string,
    retryable?: boolean,
    originalError?: Error,
  ) {
    super(code, message, retryable, originalError);
    this.name = 'CiscoSessionError';
  }
}
