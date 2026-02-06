import { describe, it, expect, beforeEach } from 'vitest';
import { UpsAuthManager } from '../../src/carriers/ups/auth';
import { MockHttpClient } from '../helpers/mock-http-client';
import { createOAuthTokenResponse } from '../helpers/fixtures';
import { CarrierError, CarrierErrorCode } from '../../src/domain/errors';
import type { UpsConfig } from '../../src/carriers/ups/config';

const TEST_AUTH_CONFIG: UpsConfig = {
  clientId: 'test-client-id',
  clientSecret: 'test-client-secret',
  baseUrl: 'https://onlinetools.ups.com',
  ratingApiVersion: 'v2403',
  tokenExpiryBufferMs: 60_000,
};

describe('UPS Authentication Lifecycle', () => {
  let mockHttp: MockHttpClient;
  let auth: UpsAuthManager;

  beforeEach(() => {
    mockHttp = new MockHttpClient();
    auth = new UpsAuthManager(TEST_AUTH_CONFIG, mockHttp);
  });

  // ── Token Acquisition ──────────────────────────────────────────────────────

  describe('Token Acquisition', () => {
    it('should acquire a new token on first request', async () => {
      mockHttp.queueResponse(
        createOAuthTokenResponse({ accessToken: 'fresh-token' }),
      );

      const token = await auth.getAccessToken();

      expect(token).toBe('fresh-token');
      expect(mockHttp.requests).toHaveLength(1);
    });

    it('should send correct OAuth request format', async () => {
      mockHttp.queueResponse(createOAuthTokenResponse());

      await auth.getAccessToken();

      const req = mockHttp.getRequest(0);
      expect(req.url).toBe(
        'https://onlinetools.ups.com/security/v1/oauth/token',
      );
      expect(req.method).toBe('POST');
      expect(req.headers?.['Content-Type']).toBe(
        'application/x-www-form-urlencoded',
      );
      expect(req.body).toBe('grant_type=client_credentials');

      // Verify Basic auth with base64-encoded credentials
      const expectedCreds = Buffer.from(
        'test-client-id:test-client-secret',
      ).toString('base64');
      expect(req.headers?.Authorization).toBe(`Basic ${expectedCreds}`);
    });
  });

  // ── Token Caching ─────────────────────────────────────────────────────────

  describe('Token Caching', () => {
    it('should reuse a valid cached token without making new requests', async () => {
      mockHttp.queueResponse(
        createOAuthTokenResponse({ accessToken: 'cached-token' }),
      );

      const t1 = await auth.getAccessToken();
      const t2 = await auth.getAccessToken();
      const t3 = await auth.getAccessToken();

      expect(t1).toBe('cached-token');
      expect(t2).toBe('cached-token');
      expect(t3).toBe('cached-token');
      // Only one HTTP call was made
      expect(mockHttp.requests).toHaveLength(1);
    });

    it('should clear cache when clearToken() is called', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse({ accessToken: 'old-token' }))
        .queueResponse(createOAuthTokenResponse({ accessToken: 'new-token' }));

      const t1 = await auth.getAccessToken();
      expect(t1).toBe('old-token');

      auth.clearToken();

      const t2 = await auth.getAccessToken();
      expect(t2).toBe('new-token');
      expect(mockHttp.requests).toHaveLength(2);
    });
  });

  // ── Token Refresh on Expiry ────────────────────────────────────────────────

  describe('Token Refresh on Expiry', () => {
    it('should refresh when token is within the expiry buffer', async () => {
      // Token with 1-second TTL — with 60s buffer, it's immediately "expiring"
      mockHttp
        .queueResponse(
          createOAuthTokenResponse({
            accessToken: 'short-lived',
            expiresIn: '1',
          }),
        )
        .queueResponse(
          createOAuthTokenResponse({ accessToken: 'refreshed' }),
        );

      const t1 = await auth.getAccessToken();
      expect(t1).toBe('short-lived');

      // Next call triggers refresh because token is within the 60s buffer
      const t2 = await auth.getAccessToken();
      expect(t2).toBe('refreshed');
      expect(mockHttp.requests).toHaveLength(2);
    });
  });

  // ── Concurrent Request Deduplication ───────────────────────────────────────

  describe('Concurrent Request Deduplication', () => {
    it('should make only one HTTP call for concurrent token requests', async () => {
      mockHttp.queueResponse(
        createOAuthTokenResponse({ accessToken: 'deduped' }),
      );

      const results = await Promise.all([
        auth.getAccessToken(),
        auth.getAccessToken(),
        auth.getAccessToken(),
        auth.getAccessToken(),
        auth.getAccessToken(),
      ]);

      expect(results).toEqual([
        'deduped',
        'deduped',
        'deduped',
        'deduped',
        'deduped',
      ]);
      // Only one HTTP request despite 5 concurrent calls
      expect(mockHttp.requests).toHaveLength(1);
    });
  });

  // ── Auth Failure Handling ──────────────────────────────────────────────────

  describe('Auth Failure Handling', () => {
    it('should throw AUTHENTICATION_FAILED on 401 response', async () => {
      mockHttp.queueResponse({
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        data: { error: 'invalid_client' },
      });

      const error = await auth.getAccessToken().catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      const ce = error as CarrierError;
      expect(ce.code).toBe(CarrierErrorCode.AUTHENTICATION_FAILED);
      expect(ce.carrier).toBe('ups');
      expect(ce.httpStatus).toBe(401);
    });

    it('should throw AUTHENTICATION_FAILED on network error', async () => {
      mockHttp.queueResponse(new Error('ECONNREFUSED'));

      const error = await auth.getAccessToken().catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(
        CarrierErrorCode.AUTHENTICATION_FAILED,
      );
    });

    it('should throw MALFORMED_RESPONSE on invalid expires_in', async () => {
      mockHttp.queueResponse(
        MockHttpClient.jsonResponse({
          token_type: 'Bearer',
          access_token: 'some-token',
          expires_in: 'not-a-number',
          status: 'approved',
        }),
      );

      const error = await auth.getAccessToken().catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(
        CarrierErrorCode.MALFORMED_RESPONSE,
      );
    });
  });
});
