/**
 * UPS API types — these mirror the UPS Rating API request/response shapes.
 *
 * These types are ONLY used internally within the UPS carrier module.
 * External callers never interact with these types directly. The mapper
 * module translates between these and the domain types.
 */

// ─── Request Types ─────────────────────────────────────────────────────────────

export interface UpsRateRequest {
  RateRequest: {
    Request: {
      SubVersion: string;
      TransactionReference?: {
        CustomerContext?: string;
      };
    };
    Shipment: UpsShipment;
  };
}

export interface UpsShipment {
  Shipper: UpsShipper;
  ShipTo: UpsShipTarget;
  ShipFrom: UpsShipTarget;
  Service?: UpsService;
  Package: UpsPackage[];
  ShipmentRatingOptions?: {
    NegotiatedRatesIndicator?: string;
  };
}

export interface UpsShipper {
  Name?: string;
  ShipperNumber?: string;
  Address: UpsAddress;
}

export interface UpsShipTarget {
  Name?: string;
  Address: UpsAddress;
}

export interface UpsAddress {
  AddressLine: string[];
  City: string;
  StateProvinceCode: string;
  PostalCode: string;
  CountryCode: string;
}

export interface UpsService {
  Code: string;
  Description?: string;
}

export interface UpsPackage {
  PackagingType: {
    Code: string;
    Description?: string;
  };
  Dimensions: {
    UnitOfMeasurement: {
      Code: string;
      Description?: string;
    };
    Length: string;
    Width: string;
    Height: string;
  };
  PackageWeight: {
    UnitOfMeasurement: {
      Code: string;
      Description?: string;
    };
    Weight: string;
  };
}

// ─── Response Types ────────────────────────────────────────────────────────────

export interface UpsRateResponse {
  RateResponse: {
    Response: {
      ResponseStatus: {
        Code: string;
        Description: string;
      };
      Alert?: UpsAlert | UpsAlert[];
      TransactionReference?: {
        CustomerContext?: string;
      };
    };
    RatedShipment: UpsRatedShipment | UpsRatedShipment[];
  };
}

export interface UpsAlert {
  Code: string;
  Description: string;
}

export interface UpsRatedShipment {
  Service: UpsService;
  RatedShipmentAlert?: UpsAlert | UpsAlert[];
  BillingWeight: {
    UnitOfMeasurement: {
      Code: string;
      Description?: string;
    };
    Weight: string;
  };
  TransportationCharges: UpsCharge;
  ServiceOptionsCharges: UpsCharge;
  TotalCharges: UpsCharge;
  GuaranteedDelivery?: {
    BusinessDaysInTransit?: string;
    DeliveryByTime?: string;
  };
  RatedPackage?: unknown[];
  NegotiatedRateCharges?: {
    TotalCharge: UpsCharge;
  };
}

export interface UpsCharge {
  CurrencyCode: string;
  MonetaryValue: string;
}

// ─── Auth Types ────────────────────────────────────────────────────────────────

export interface UpsOAuthResponse {
  token_type: string;
  issued_at: string;
  client_id: string;
  access_token: string;
  scope: string;
  expires_in: string;
  status: string;
}

// ─── Error Types ───────────────────────────────────────────────────────────────

export interface UpsErrorResponse {
  response: {
    errors: UpsApiError[];
  };
}

export interface UpsApiError {
  code: string;
  message: string;
}
