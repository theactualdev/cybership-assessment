/**
 * Carrier-agnostic domain types.
 *
 * These types represent the internal model used by the shipping service.
 * No carrier-specific details should leak into these types. External callers
 * interact exclusively with these domain models.
 */

export interface Address {
  name?: string;
  addressLines: string[];
  city: string;
  stateProvinceCode: string;
  postalCode: string;
  /** ISO 3166-1 alpha-2 country code (e.g., "US", "CA") */
  countryCode: string;
}

export interface PackageDimensions {
  length: number;
  width: number;
  height: number;
  unit: DimensionUnit;
}

export type DimensionUnit = 'IN' | 'CM';

export interface PackageWeight {
  value: number;
  unit: WeightUnit;
}

export type WeightUnit = 'LBS' | 'KGS';

export interface ShippingPackage {
  dimensions: PackageDimensions;
  weight: PackageWeight;
  packagingType?: PackagingType;
}

export type PackagingType =
  | 'CUSTOM'
  | 'LETTER'
  | 'TUBE'
  | 'PAK'
  | 'BOX_SMALL'
  | 'BOX_MEDIUM'
  | 'BOX_LARGE';

export interface RateRequest {
  origin: Address;
  destination: Address;
  packages: ShippingPackage[];
  /** Optional: specific service code or name. Omit to shop all services. */
  serviceLevel?: string;
}

export interface RateQuote {
  carrier: string;
  serviceCode: string;
  serviceName: string;
  totalPrice: MonetaryAmount;
  transportationPrice: MonetaryAmount;
  serviceOptionsPrice: MonetaryAmount;
  billingWeight?: BillingWeight;
  estimatedDeliveryDays?: number;
  guaranteedDelivery: boolean;
  warnings: string[];
}

export interface MonetaryAmount {
  /** String to preserve decimal precision */
  amount: string;
  currency: string;
}

export interface BillingWeight {
  value: string;
  unit: WeightUnit;
}

/** Supported carrier operations — used for capability discovery */
export type CarrierOperation =
  | 'rating'
  | 'labeling'
  | 'tracking'
  | 'address_validation';
