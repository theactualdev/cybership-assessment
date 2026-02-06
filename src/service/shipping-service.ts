import type { RateRequest, RateQuote } from '../domain/types';
import { RateRequestSchema } from '../domain/validation';
import { CarrierError, CarrierErrorCode } from '../domain/errors';
import type { CarrierRegistry } from '../carriers/registry';

/**
 * Main shipping service facade.
 *
 * Provides a unified API for all carrier operations. Handles input
 * validation, dispatches to the appropriate carrier providers, and
 * aggregates results.
 */
export class ShippingService {
  constructor(private readonly registry: CarrierRegistry) {}

  /**
   * Get rate quotes from one or more carriers.
   *
   * Validates input, queries all specified carriers concurrently, and
   * returns a unified, price-sorted list of rate quotes.
   *
   * @param request - The rate request with origin, destination, and packages
   * @param carriers - Optional carrier names to query. Omit to query all registered carriers.
   * @returns Normalized rate quotes sorted by total price (lowest first)
   */
  async getRates(
    request: RateRequest,
    carriers?: string[],
  ): Promise<RateQuote[]> {
    // Validate input before making any API calls
    const validation = RateRequestSchema.safeParse(request);
    if (!validation.success) {
      const details = validation.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      throw new CarrierError({
        code: CarrierErrorCode.VALIDATION_ERROR,
        message: `Invalid rate request: ${details}`,
        cause: validation.error,
      });
    }

    // Resolve providers
    const providers = carriers
      ? carriers.map((name) => this.registry.get(name))
      : this.registry.getAll();

    if (providers.length === 0) {
      throw new CarrierError({
        code: CarrierErrorCode.CARRIER_NOT_FOUND,
        message: 'No carriers registered or specified',
      });
    }

    // Query all carriers concurrently
    const results = await Promise.allSettled(
      providers.map((provider) => provider.getRates(request)),
    );

    const quotes: RateQuote[] = [];
    const errors: CarrierError[] = [];

    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      if (result.status === 'fulfilled') {
        quotes.push(...result.value);
      } else {
        // Collect errors — don't fail the whole request if one carrier errors
        // when other carriers succeed
        const error =
          result.reason instanceof CarrierError
            ? result.reason
            : new CarrierError({
                code: CarrierErrorCode.UNKNOWN_ERROR,
                message: result.reason?.message ?? 'Unknown error',
                carrier: providers[i].name,
                cause: result.reason,
              });
        errors.push(error);
      }
    }

    // If ALL carriers failed, throw the first error
    if (quotes.length === 0 && errors.length > 0) {
      throw errors[0];
    }

    // Sort by price (lowest first)
    return quotes.sort(
      (a, b) => parseFloat(a.totalPrice.amount) - parseFloat(b.totalPrice.amount),
    );
  }
}
