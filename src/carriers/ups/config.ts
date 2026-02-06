import type { UpsEnvConfig } from '../../config/index';

/**
 * UPS-specific configuration.
 * Wraps environment config with UPS-specific defaults and constants.
 */
export interface UpsConfig {
  clientId: string;
  clientSecret: string;
  baseUrl: string;
  accountNumber?: string;
  /** API version for the rating endpoint */
  ratingApiVersion: string;
  /** Buffer in ms before token expiry to trigger proactive refresh */
  tokenExpiryBufferMs: number;
}

/**
 * UPS service code to human-readable name mapping.
 * Based on the UPS Rating API documentation.
 */
export const UPS_SERVICE_CODES: Record<string, string> = {
  '01': 'UPS Next Day Air',
  '02': 'UPS 2nd Day Air',
  '03': 'UPS Ground',
  '07': 'UPS Worldwide Express',
  '08': 'UPS Worldwide Expedited',
  '11': 'UPS Standard',
  '12': 'UPS 3 Day Select',
  '13': 'UPS Next Day Air Saver',
  '14': 'UPS Next Day Air Early',
  '54': 'UPS Worldwide Express Plus',
  '59': 'UPS 2nd Day Air A.M.',
  '65': 'UPS Saver',
  '82': 'UPS Today Standard',
  '83': 'UPS Today Dedicated Courier',
  '84': 'UPS Today Intercity',
  '85': 'UPS Today Express',
  '86': 'UPS Today Express Saver',
  '96': 'UPS Worldwide Express Freight',
};

/**
 * Mapping from domain packaging types to UPS packaging type codes.
 */
export const UPS_PACKAGING_CODES: Record<string, string> = {
  CUSTOM: '02',
  LETTER: '01',
  TUBE: '03',
  PAK: '04',
  BOX_SMALL: '21',
  BOX_MEDIUM: '24',
  BOX_LARGE: '25',
};

export function createUpsConfig(env: UpsEnvConfig): UpsConfig {
  return {
    clientId: env.clientId,
    clientSecret: env.clientSecret,
    baseUrl: env.baseUrl,
    accountNumber: env.accountNumber,
    ratingApiVersion: 'v2403',
    tokenExpiryBufferMs: 60_000, // Refresh 60s before expiry
  };
}
