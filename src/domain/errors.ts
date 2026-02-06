/**
 * Structured error types for the carrier integration service.
 *
 * Callers receive meaningful, actionable errors regardless of the underlying
 * carrier. Every error includes a typed code, human-readable message, and
 * optional carrier/HTTP context.
 */

export enum CarrierErrorCode {
  /** Authentication with the carrier failed (invalid credentials, expired token) */
  AUTHENTICATION_FAILED = 'AUTHENTICATION_FAILED',
  /** The carrier's rate limit has been exceeded */
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  /** Input validation failed before making the API call */
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  /** A network-level error occurred (DNS, connection refused, etc.) */
  NETWORK_ERROR = 'NETWORK_ERROR',
  /** The request to the carrier timed out */
  TIMEOUT = 'TIMEOUT',
  /** The carrier API returned an error response */
  CARRIER_API_ERROR = 'CARRIER_API_ERROR',
  /** The carrier response could not be parsed or was missing expected data */
  MALFORMED_RESPONSE = 'MALFORMED_RESPONSE',
  /** The carrier is not registered in the registry */
  CARRIER_NOT_FOUND = 'CARRIER_NOT_FOUND',
  /** The requested operation is not supported by the carrier */
  OPERATION_NOT_SUPPORTED = 'OPERATION_NOT_SUPPORTED',
  /** An unexpected error occurred */
  UNKNOWN_ERROR = 'UNKNOWN_ERROR',
}

export interface CarrierErrorDetails {
  code: CarrierErrorCode;
  message: string;
  carrier?: string;
  httpStatus?: number;
  cause?: unknown;
  carrierErrorCodes?: string[];
}

export class CarrierError extends Error {
  public readonly code: CarrierErrorCode;
  public readonly carrier?: string;
  public readonly httpStatus?: number;
  public readonly details?: unknown;
  public readonly carrierErrorCodes?: string[];

  constructor(params: CarrierErrorDetails) {
    super(params.message);
    this.name = 'CarrierError';
    this.code = params.code;
    this.carrier = params.carrier;
    this.httpStatus = params.httpStatus;
    this.details = params.cause;
    this.carrierErrorCodes = params.carrierErrorCodes;

    // Maintain proper stack trace in V8
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, CarrierError);
    }
  }

  /** Serialize to a plain object for logging or API responses */
  toJSON(): CarrierErrorDetails {
    return {
      code: this.code,
      message: this.message,
      carrier: this.carrier,
      httpStatus: this.httpStatus,
      cause: this.details,
      carrierErrorCodes: this.carrierErrorCodes,
    };
  }
}
