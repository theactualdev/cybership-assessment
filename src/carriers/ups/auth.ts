import { CarrierError, CarrierErrorCode } from '../../domain/errors';
import type { HttpClient } from '../../http/client';
import type { UpsConfig } from './config';
import type { UpsOAuthResponse } from './types';

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

/**
 * Manages UPS OAuth 2.0 client-credentials authentication.
 *
 * Features:
 * - Token caching and reuse until expiry
 * - Proactive refresh before expiry (configurable buffer)
 * - Concurrent request deduplication (only one refresh in-flight at a time)
 * - Transparent to callers — just call getAccessToken()
 */
export class UpsAuthManager {
  private cachedToken: CachedToken | null = null;
  private refreshPromise: Promise<string> | null = null;

  constructor(
    private readonly config: UpsConfig,
    private readonly httpClient: HttpClient,
  ) {}

  /**
   * Returns a valid access token, refreshing if needed.
   * Safe to call concurrently — only one refresh will execute at a time.
   */
  async getAccessToken(): Promise<string> {
    // Return cached token if it's still valid (not within the expiry buffer)
    if (this.cachedToken && !this.isExpiringSoon(this.cachedToken)) {
      return this.cachedToken.accessToken;
    }

    // Deduplicate concurrent refresh requests — all waiters share one promise
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = this.acquireToken();
    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  /** Clear the cached token (useful for testing or forced re-auth) */
  clearToken(): void {
    this.cachedToken = null;
    this.refreshPromise = null;
  }

  private isExpiringSoon(token: CachedToken): boolean {
    return Date.now() >= token.expiresAt - this.config.tokenExpiryBufferMs;
  }

  /** Acquire a new token from the UPS OAuth endpoint */
  private async acquireToken(): Promise<string> {
    const credentials = Buffer.from(
      `${this.config.clientId}:${this.config.clientSecret}`,
    ).toString('base64');

    let response;
    try {
      response = await this.httpClient.request<UpsOAuthResponse>({
        url: `${this.config.baseUrl}/security/v1/oauth/token`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${credentials}`,
        },
        body: 'grant_type=client_credentials',
      });
    } catch (error) {
      throw new CarrierError({
        code: CarrierErrorCode.AUTHENTICATION_FAILED,
        message: 'Failed to acquire UPS OAuth token: network error',
        carrier: 'ups',
        cause: error,
      });
    }

    if (response.status !== 200) {
      throw new CarrierError({
        code: CarrierErrorCode.AUTHENTICATION_FAILED,
        message: `UPS OAuth token request failed with status ${response.status}`,
        carrier: 'ups',
        httpStatus: response.status,
        cause: response.data,
      });
    }

    const expiresInMs = parseInt(response.data.expires_in, 10) * 1000;
    if (isNaN(expiresInMs) || expiresInMs <= 0) {
      throw new CarrierError({
        code: CarrierErrorCode.MALFORMED_RESPONSE,
        message: 'Invalid expires_in value in UPS OAuth response',
        carrier: 'ups',
        cause: response.data,
      });
    }

    this.cachedToken = {
      accessToken: response.data.access_token,
      expiresAt: Date.now() + expiresInMs,
    };

    return this.cachedToken.accessToken;
  }
}
