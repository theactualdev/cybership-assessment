import { randomUUID } from 'node:crypto';
import { CarrierError, CarrierErrorCode } from '../../domain/errors';
import type { HttpClient, HttpResponse } from '../../http/client';
import type { UpsAuthManager } from './auth';
import type { UpsConfig } from './config';
import type { UpsErrorResponse } from './types';

/**
 * Authenticated HTTP client for UPS APIs.
 *
 * Wraps the generic HttpClient with UPS-specific concerns:
 * - Automatic OAuth token injection
 * - UPS transaction headers
 * - Structured error mapping for HTTP status codes
 *
 * All UPS operations (rating, tracking, labeling) share this client.
 */
export class UpsApiClient {
  constructor(
    private readonly config: UpsConfig,
    private readonly httpClient: HttpClient,
    private readonly auth: UpsAuthManager,
  ) {}

  /**
   * Make an authenticated POST request to a UPS API endpoint.
   */
  async request<TRequest, TResponse>(
    path: string,
    body: TRequest,
    queryParams?: Record<string, string>,
  ): Promise<TResponse> {
    const token = await this.auth.getAccessToken();

    const queryString = queryParams
      ? '?' + new URLSearchParams(queryParams).toString()
      : '';
    const url = `${this.config.baseUrl}${path}${queryString}`;

    let response: HttpResponse;
    try {
      response = await this.httpClient.request({
        url,
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          transId: randomUUID(),
          transactionSrc: 'cybership',
        },
        body: body as Record<string, unknown>,
      });
    } catch (error) {
      // Distinguish timeout from other network errors
      if (error instanceof Error && error.name === 'AbortError') {
        throw new CarrierError({
          code: CarrierErrorCode.TIMEOUT,
          message: 'Request to UPS API timed out',
          carrier: 'ups',
          cause: error,
        });
      }

      throw new CarrierError({
        code: CarrierErrorCode.NETWORK_ERROR,
        message: `Network error communicating with UPS API: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
        carrier: 'ups',
        cause: error,
      });
    }

    // ── Map HTTP status codes to structured errors ─────────────────────────

    if (response.status === 401 || response.status === 403) {
      // Token may have been revoked — clear cache and signal auth failure
      this.auth.clearToken();
      throw new CarrierError({
        code: CarrierErrorCode.AUTHENTICATION_FAILED,
        message: 'UPS API authentication failed',
        carrier: 'ups',
        httpStatus: response.status,
        cause: response.data,
      });
    }

    if (response.status === 429) {
      throw new CarrierError({
        code: CarrierErrorCode.RATE_LIMIT_EXCEEDED,
        message: 'UPS API rate limit exceeded',
        carrier: 'ups',
        httpStatus: response.status,
        cause: response.data,
      });
    }

    if (response.status >= 400) {
      const errorData = response.data as UpsErrorResponse | undefined;
      const errors = errorData?.response?.errors ?? [];
      throw new CarrierError({
        code: CarrierErrorCode.CARRIER_API_ERROR,
        message:
          errors.length > 0
            ? `UPS API error: ${errors.map((e) => e.message).join('; ')}`
            : `UPS API returned HTTP ${response.status}`,
        carrier: 'ups',
        httpStatus: response.status,
        cause: response.data,
        carrierErrorCodes: errors.map((e) => e.code),
      });
    }

    return response.data as TResponse;
  }
}
