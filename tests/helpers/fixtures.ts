import type { HttpResponse } from '../../src/http/client';
import type { RateRequest } from '../../src/domain/types';
import { MockHttpClient } from './mock-http-client';

/**
 * Shared test fixtures and factory functions.
 */

/** Create a valid UPS OAuth token response */
export function createOAuthTokenResponse(overrides?: {
  accessToken?: string;
  expiresIn?: string;
}): HttpResponse {
  return MockHttpClient.jsonResponse({
    token_type: 'Bearer',
    issued_at: Date.now().toString(),
    client_id: 'test-client-id',
    access_token: overrides?.accessToken ?? 'test-access-token-123',
    scope: '',
    expires_in: overrides?.expiresIn ?? '14399',
    status: 'approved',
  });
}

/** Standard test UPS configuration (no real credentials) */
export const TEST_UPS_CONFIG = {
  clientId: 'test-client-id',
  clientSecret: 'test-client-secret',
  baseUrl: 'https://onlinetools.ups.com',
  accountNumber: 'TEST123',
};

/** Standard test rate request — Atlanta to New York, single package */
export const SAMPLE_RATE_REQUEST: RateRequest = {
  origin: {
    name: 'Shipper',
    addressLines: ['123 Main St'],
    city: 'Atlanta',
    stateProvinceCode: 'GA',
    postalCode: '30301',
    countryCode: 'US',
  },
  destination: {
    name: 'Recipient',
    addressLines: ['456 Oak Ave'],
    city: 'New York',
    stateProvinceCode: 'NY',
    postalCode: '10001',
    countryCode: 'US',
  },
  packages: [
    {
      dimensions: { length: 10, width: 7, height: 5, unit: 'IN' },
      weight: { value: 7, unit: 'LBS' },
    },
  ],
};
