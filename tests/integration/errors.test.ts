import { describe, it, expect, beforeEach } from 'vitest';
import { UpsProvider } from '../../src/carriers/ups/index';
import { ShippingService } from '../../src/service/shipping-service';
import { CarrierRegistry } from '../../src/carriers/registry';
import { CarrierError, CarrierErrorCode } from '../../src/domain/errors';
import { MockHttpClient } from '../helpers/mock-http-client';
import {
  createOAuthTokenResponse,
  TEST_UPS_CONFIG,
  SAMPLE_RATE_REQUEST,
} from '../helpers/fixtures';
import type { RateRequest } from '../../src/domain/types';

describe('Error Handling', () => {
  let mockHttp: MockHttpClient;
  let service: ShippingService;

  beforeEach(() => {
    mockHttp = new MockHttpClient();
    const registry = new CarrierRegistry();
    registry.register(new UpsProvider(TEST_UPS_CONFIG, mockHttp));
    service = new ShippingService(registry);
  });

  // ── Input Validation ───────────────────────────────────────────────────────

  describe('Input Validation', () => {
    it('should reject request with missing origin', async () => {
      const badRequest = {
        ...SAMPLE_RATE_REQUEST,
        origin: undefined,
      } as unknown as RateRequest;

      const error = await service.getRates(badRequest).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(
        CarrierErrorCode.VALIDATION_ERROR,
      );
    });

    it('should reject request with empty packages array', async () => {
      const badRequest = { ...SAMPLE_RATE_REQUEST, packages: [] };

      const error = await service.getRates(badRequest).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(
        CarrierErrorCode.VALIDATION_ERROR,
      );
    });

    it('should reject request with negative weight', async () => {
      const badRequest: RateRequest = {
        ...SAMPLE_RATE_REQUEST,
        packages: [
          {
            dimensions: { length: 10, width: 7, height: 5, unit: 'IN' },
            weight: { value: -1, unit: 'LBS' },
          },
        ],
      };

      const error = await service.getRates(badRequest).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(
        CarrierErrorCode.VALIDATION_ERROR,
      );
    });

    it('should reject request with invalid country code length', async () => {
      const badRequest: RateRequest = {
        ...SAMPLE_RATE_REQUEST,
        origin: { ...SAMPLE_RATE_REQUEST.origin, countryCode: 'USA' },
      };

      const error = await service.getRates(badRequest).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(
        CarrierErrorCode.VALIDATION_ERROR,
      );
    });

    it('should provide descriptive validation error messages', async () => {
      const badRequest = { ...SAMPLE_RATE_REQUEST, packages: [] };

      const error = await service.getRates(badRequest).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).message).toContain('packages');
    });

    it('should validate before making any HTTP requests', async () => {
      const badRequest = { ...SAMPLE_RATE_REQUEST, packages: [] };

      await service.getRates(badRequest).catch(() => {});

      // No HTTP requests should have been made
      expect(mockHttp.requests).toHaveLength(0);
    });
  });

  // ── HTTP Error Responses ───────────────────────────────────────────────────

  describe('HTTP Error Responses', () => {
    it('should handle 401 Unauthorized as AUTHENTICATION_FAILED', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse({
          status: 401,
          statusText: 'Unauthorized',
          headers: {},
          data: {
            response: {
              errors: [
                { code: '250003', message: 'Invalid Access Token' },
              ],
            },
          },
        });

      const error = await service
        .getRates(SAMPLE_RATE_REQUEST)
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(
        CarrierErrorCode.AUTHENTICATION_FAILED,
      );
      expect((error as CarrierError).httpStatus).toBe(401);
    });

    it('should handle 429 Too Many Requests as RATE_LIMIT_EXCEEDED', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse({
          status: 429,
          statusText: 'Too Many Requests',
          headers: {},
          data: { message: 'Rate limit exceeded' },
        });

      const error = await service
        .getRates(SAMPLE_RATE_REQUEST)
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(
        CarrierErrorCode.RATE_LIMIT_EXCEEDED,
      );
    });

    it('should handle 400 Bad Request as CARRIER_API_ERROR with details', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse({
          status: 400,
          statusText: 'Bad Request',
          headers: {},
          data: {
            response: {
              errors: [
                {
                  code: '111210',
                  message:
                    'The requested service is unavailable between the selected locations',
                },
              ],
            },
          },
        });

      const error = await service
        .getRates(SAMPLE_RATE_REQUEST)
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      const ce = error as CarrierError;
      expect(ce.code).toBe(CarrierErrorCode.CARRIER_API_ERROR);
      expect(ce.httpStatus).toBe(400);
      expect(ce.carrierErrorCodes).toContain('111210');
      expect(ce.message).toContain('unavailable');
    });

    it('should handle 500 Internal Server Error as CARRIER_API_ERROR', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse({
          status: 500,
          statusText: 'Internal Server Error',
          headers: {},
          data: {
            response: {
              errors: [{ code: '999999', message: 'Internal error' }],
            },
          },
        });

      const error = await service
        .getRates(SAMPLE_RATE_REQUEST)
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(
        CarrierErrorCode.CARRIER_API_ERROR,
      );
      expect((error as CarrierError).httpStatus).toBe(500);
    });
  });

  // ── Network Errors ─────────────────────────────────────────────────────────

  describe('Network Errors', () => {
    it('should handle timeout as TIMEOUT error', async () => {
      const abortError = new Error('The operation was aborted');
      abortError.name = 'AbortError';

      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(abortError);

      const error = await service
        .getRates(SAMPLE_RATE_REQUEST)
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(CarrierErrorCode.TIMEOUT);
    });

    it('should handle connection refused as NETWORK_ERROR', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(new Error('ECONNREFUSED'));

      const error = await service
        .getRates(SAMPLE_RATE_REQUEST)
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(CarrierErrorCode.NETWORK_ERROR);
    });

    it('should handle DNS resolution failure as NETWORK_ERROR', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(new Error('getaddrinfo ENOTFOUND api.ups.com'));

      const error = await service
        .getRates(SAMPLE_RATE_REQUEST)
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(CarrierErrorCode.NETWORK_ERROR);
    });
  });

  // ── Malformed Responses ────────────────────────────────────────────────────

  describe('Malformed Responses', () => {
    it('should handle missing RatedShipment as MALFORMED_RESPONSE', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(
          MockHttpClient.jsonResponse({
            RateResponse: {
              Response: {
                ResponseStatus: { Code: '1', Description: 'Success' },
              },
              // Missing RatedShipment
            },
          }),
        );

      const error = await service
        .getRates(SAMPLE_RATE_REQUEST)
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(
        CarrierErrorCode.MALFORMED_RESPONSE,
      );
    });

    it('should handle null response body as MALFORMED_RESPONSE', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(MockHttpClient.jsonResponse(null));

      const error = await service
        .getRates(SAMPLE_RATE_REQUEST)
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(
        CarrierErrorCode.MALFORMED_RESPONSE,
      );
    });
  });

  // ── Carrier Registry ──────────────────────────────────────────────────────

  describe('Carrier Registry', () => {
    it('should throw CARRIER_NOT_FOUND for an unknown carrier', async () => {
      const error = await service
        .getRates(SAMPLE_RATE_REQUEST, ['fedex'])
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(
        CarrierErrorCode.CARRIER_NOT_FOUND,
      );
    });

    it('should throw when no carriers are registered', async () => {
      const emptyRegistry = new CarrierRegistry();
      const emptyService = new ShippingService(emptyRegistry);

      const error = await emptyService
        .getRates(SAMPLE_RATE_REQUEST)
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CarrierError);
      expect((error as CarrierError).code).toBe(
        CarrierErrorCode.CARRIER_NOT_FOUND,
      );
    });
  });

  // ── Error Serialization ───────────────────────────────────────────────────

  describe('Error Serialization', () => {
    it('should serialize errors to JSON with all relevant fields', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse({
          status: 400,
          statusText: 'Bad Request',
          headers: {},
          data: {
            response: {
              errors: [
                { code: '111210', message: 'Service unavailable' },
              ],
            },
          },
        });

      const error = await service
        .getRates(SAMPLE_RATE_REQUEST)
        .catch((e: unknown) => e);

      const json = (error as CarrierError).toJSON();

      expect(json).toHaveProperty('code');
      expect(json).toHaveProperty('message');
      expect(json).toHaveProperty('carrier');
      expect(json).toHaveProperty('httpStatus');
      expect(json.code).toBe(CarrierErrorCode.CARRIER_API_ERROR);
    });
  });
});
