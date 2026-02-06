import type {
  Address,
  RateRequest,
  RateQuote,
  ShippingPackage,
  WeightUnit,
} from '../../domain/types';
import { UPS_PACKAGING_CODES, UPS_SERVICE_CODES, type UpsConfig } from './config';
import type {
  UpsAddress,
  UpsAlert,
  UpsPackage,
  UpsRateRequest,
  UpsRatedShipment,
  UpsService,
  UpsShipTarget,
  UpsShipper,
} from './types';

/**
 * Maps between domain models and UPS API types.
 *
 * This module is the single boundary between internal and external
 * representations. All carrier-specific format details are contained here.
 */

// ─── Domain → UPS ──────────────────────────────────────────────────────────────

export function buildUpsRateRequest(
  request: RateRequest,
  config: UpsConfig,
): UpsRateRequest {
  return {
    RateRequest: {
      Request: {
        SubVersion: config.ratingApiVersion.replace('v', ''),
      },
      Shipment: {
        Shipper: mapToShipper(request.origin, config.accountNumber),
        ShipTo: mapToShipTarget(request.destination),
        ShipFrom: mapToShipTarget(request.origin),
        ...(request.serviceLevel
          ? { Service: mapServiceLevel(request.serviceLevel) }
          : {}),
        Package: request.packages.map(mapToUpsPackage),
      },
    },
  };
}

// ─── UPS → Domain ──────────────────────────────────────────────────────────────

export function mapUpsRatedShipmentToQuote(
  rated: UpsRatedShipment,
): RateQuote {
  const serviceCode = rated.Service.Code;
  const serviceName =
    UPS_SERVICE_CODES[serviceCode] ?? `UPS Service ${serviceCode}`;
  const alerts = normalizeAlerts(rated.RatedShipmentAlert);

  return {
    carrier: 'ups',
    serviceCode,
    serviceName,
    totalPrice: {
      amount: rated.TotalCharges.MonetaryValue,
      currency: rated.TotalCharges.CurrencyCode,
    },
    transportationPrice: {
      amount: rated.TransportationCharges.MonetaryValue,
      currency: rated.TransportationCharges.CurrencyCode,
    },
    serviceOptionsPrice: {
      amount: rated.ServiceOptionsCharges.MonetaryValue,
      currency: rated.ServiceOptionsCharges.CurrencyCode,
    },
    billingWeight: rated.BillingWeight
      ? {
          value: rated.BillingWeight.Weight,
          unit: rated.BillingWeight.UnitOfMeasurement.Code as WeightUnit,
        }
      : undefined,
    estimatedDeliveryDays: rated.GuaranteedDelivery?.BusinessDaysInTransit
      ? parseInt(rated.GuaranteedDelivery.BusinessDaysInTransit, 10)
      : undefined,
    guaranteedDelivery: !!rated.GuaranteedDelivery,
    warnings: alerts.map((a) => `[${a.Code}] ${a.Description}`),
  };
}

// ─── Internal helpers ──────────────────────────────────────────────────────────

function mapToShipper(
  address: Address,
  accountNumber?: string,
): UpsShipper {
  return {
    Name: address.name,
    ...(accountNumber ? { ShipperNumber: accountNumber } : {}),
    Address: mapToUpsAddress(address),
  };
}

function mapToShipTarget(address: Address): UpsShipTarget {
  return {
    Name: address.name,
    Address: mapToUpsAddress(address),
  };
}

function mapToUpsAddress(address: Address): UpsAddress {
  return {
    AddressLine: address.addressLines,
    City: address.city,
    StateProvinceCode: address.stateProvinceCode,
    PostalCode: address.postalCode,
    CountryCode: address.countryCode,
  };
}

function mapToUpsPackage(pkg: ShippingPackage): UpsPackage {
  const packagingCode = pkg.packagingType
    ? (UPS_PACKAGING_CODES[pkg.packagingType] ?? '02')
    : '02'; // Default: Customer Supplied Package

  return {
    PackagingType: {
      Code: packagingCode,
      Description: 'Package',
    },
    Dimensions: {
      UnitOfMeasurement: {
        Code: pkg.dimensions.unit,
        Description: pkg.dimensions.unit === 'IN' ? 'Inches' : 'Centimeters',
      },
      Length: pkg.dimensions.length.toString(),
      Width: pkg.dimensions.width.toString(),
      Height: pkg.dimensions.height.toString(),
    },
    PackageWeight: {
      UnitOfMeasurement: {
        Code: pkg.weight.unit,
        Description: pkg.weight.unit === 'LBS' ? 'Pounds' : 'Kilograms',
      },
      Weight: pkg.weight.value.toString(),
    },
  };
}

function mapServiceLevel(serviceLevel: string): UpsService {
  // If the caller passes a known UPS service code, use it directly
  if (UPS_SERVICE_CODES[serviceLevel]) {
    return { Code: serviceLevel };
  }

  // Try to find by service name (case-insensitive)
  const entry = Object.entries(UPS_SERVICE_CODES).find(
    ([, name]) => name.toLowerCase() === serviceLevel.toLowerCase(),
  );
  if (entry) {
    return { Code: entry[0] };
  }

  // Fall through: use the value as-is (caller may know a code we don't map)
  return { Code: serviceLevel };
}

/** UPS sometimes returns a single alert object instead of an array */
function normalizeAlerts(alerts?: UpsAlert | UpsAlert[]): UpsAlert[] {
  if (!alerts) return [];
  return Array.isArray(alerts) ? alerts : [alerts];
}
