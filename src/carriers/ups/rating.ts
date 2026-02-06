import type { RateRequest, RateQuote } from '../../domain/types';
import { CarrierError, CarrierErrorCode } from '../../domain/errors';
import type { UpsApiClient } from './client';
import type { UpsConfig } from './config';
import type { UpsRateResponse, UpsRatedShipment } from './types';
import { buildUpsRateRequest, mapUpsRatedShipmentToQuote } from './mapper';

/**
 * UPS Rating operation.
 *
 * Fetches shipping rates from the UPS Rating API. Supports both
 * single-service ("Rate") and all-services ("Shop") request types.
 */
export class UpsRatingService {
  constructor(
    private readonly apiClient: UpsApiClient,
    private readonly config: UpsConfig,
  ) {}

  /**
   * Get rate quotes from UPS.
   *
   * @param request - Domain-level rate request
   * @returns Normalized rate quotes
   */
  async getRates(request: RateRequest): Promise<RateQuote[]> {
    const upsRequest = buildUpsRateRequest(request, this.config);

    // "Rate" returns a single service, "Shop" returns all available services
    const requestOption = request.serviceLevel ? 'Rate' : 'Shop';

    let response: UpsRateResponse;
    try {
      response = await this.apiClient.request<typeof upsRequest, UpsRateResponse>(
        `/api/rating/${this.config.ratingApiVersion}/${requestOption}`,
        upsRequest,
        { additionalinfo: 'rate' },
      );
    } catch (error) {
      // Re-throw CarrierErrors as-is; wrap anything else
      if (error instanceof CarrierError) {
        throw error;
      }
      throw new CarrierError({
        code: CarrierErrorCode.UNKNOWN_ERROR,
        message: 'Unexpected error while fetching UPS rates',
        carrier: 'ups',
        cause: error,
      });
    }

    // Validate the response contains the expected data
    if (!response?.RateResponse?.RatedShipment) {
      throw new CarrierError({
        code: CarrierErrorCode.MALFORMED_RESPONSE,
        message: 'UPS rate response is missing RatedShipment data',
        carrier: 'ups',
        cause: response,
      });
    }

    // UPS returns a single object when there's one result, an array for multiple
    const ratedShipments = normalizeToArray(response.RateResponse.RatedShipment);
    return ratedShipments.map(mapUpsRatedShipmentToQuote);
  }
}

function normalizeToArray<T>(value: T | T[]): T[] {
  return Array.isArray(value) ? value : [value];
}
