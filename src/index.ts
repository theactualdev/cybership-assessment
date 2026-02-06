/**
 * Cybership Carrier Integration Service
 *
 * Public API exports for the shipping carrier integration service.
 */

// Domain types
export type {
  Address,
  PackageDimensions,
  PackageWeight,
  ShippingPackage,
  RateRequest,
  RateQuote,
  MonetaryAmount,
  BillingWeight,
  CarrierOperation,
  DimensionUnit,
  WeightUnit,
  PackagingType,
} from './domain/types';

// Error types
export { CarrierError, CarrierErrorCode } from './domain/errors';
export type { CarrierErrorDetails } from './domain/errors';

// Validation schemas
export {
  RateRequestSchema,
  AddressSchema,
  ShippingPackageSchema,
  PackageDimensionsSchema,
  PackageWeightSchema,
} from './domain/validation';

// Carrier interfaces
export type { CarrierProvider } from './carriers/types';
export { CarrierRegistry } from './carriers/registry';

// UPS carrier
export { UpsProvider } from './carriers/ups/index';

// HTTP client
export type { HttpClient, HttpRequestConfig, HttpResponse } from './http/client';
export { FetchHttpClient } from './http/client';

// Config
export type { AppConfig, UpsEnvConfig } from './config/index';
export { loadConfig } from './config/index';

// Main service
export { ShippingService } from './service/shipping-service';
