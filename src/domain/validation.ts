import { z } from 'zod';

/**
 * Zod schemas for runtime validation of domain models.
 *
 * Every input is validated against these schemas before any carrier API
 * call is made, providing early, descriptive error messages.
 */

export const AddressSchema = z.object({
  name: z.string().optional(),
  addressLines: z.array(z.string().min(1)).min(1).max(3),
  city: z.string().min(1),
  stateProvinceCode: z.string().min(1).max(5),
  postalCode: z.string().min(1).max(10),
  countryCode: z
    .string()
    .length(2, 'Country code must be a 2-letter ISO 3166-1 alpha-2 code'),
});

export const DimensionUnitSchema = z.enum(['IN', 'CM']);

export const WeightUnitSchema = z.enum(['LBS', 'KGS']);

export const PackageDimensionsSchema = z.object({
  length: z.number().positive('Length must be positive'),
  width: z.number().positive('Width must be positive'),
  height: z.number().positive('Height must be positive'),
  unit: DimensionUnitSchema,
});

export const PackageWeightSchema = z.object({
  value: z.number().positive('Weight must be positive'),
  unit: WeightUnitSchema,
});

export const PackagingTypeSchema = z.enum([
  'CUSTOM',
  'LETTER',
  'TUBE',
  'PAK',
  'BOX_SMALL',
  'BOX_MEDIUM',
  'BOX_LARGE',
]);

export const ShippingPackageSchema = z.object({
  dimensions: PackageDimensionsSchema,
  weight: PackageWeightSchema,
  packagingType: PackagingTypeSchema.optional(),
});

export const RateRequestSchema = z.object({
  origin: AddressSchema,
  destination: AddressSchema,
  packages: z.array(ShippingPackageSchema).min(1, 'At least one package is required'),
  serviceLevel: z.string().optional(),
});
