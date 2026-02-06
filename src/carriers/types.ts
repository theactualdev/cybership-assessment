import type { RateRequest, RateQuote, CarrierOperation } from '../domain/types';

/**
 * Interface that every carrier provider must implement.
 *
 * New carriers (FedEx, USPS, DHL) implement this interface without
 * modifying any existing carrier code. The registry discovers and
 * dispatches to providers at runtime.
 */
export interface CarrierProvider {
  /** Unique identifier for this carrier (e.g., 'ups', 'fedex') */
  readonly name: string;

  /** List of operations this carrier currently supports */
  readonly supportedOperations: CarrierOperation[];

  /**
   * Fetch rate quotes for a shipment.
   * Returns carrier-agnostic RateQuote objects.
   */
  getRates(request: RateRequest): Promise<RateQuote[]>;

  // ── Future operations ────────────────────────────────────────────
  // purchaseLabel(request: LabelRequest): Promise<Label>;
  // trackShipment(request: TrackingRequest): Promise<TrackingInfo>;
  // validateAddress(request: AddressValidationRequest): Promise<AddressValidationResult>;

  /** Clean up resources (e.g., clear cached tokens) */
  dispose?(): void;
}
