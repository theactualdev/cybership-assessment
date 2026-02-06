import { CarrierError, CarrierErrorCode } from '../domain/errors';
import type { CarrierProvider } from './types';

/**
 * Registry for carrier providers.
 *
 * Supports dynamic registration of new carriers at runtime. The ShippingService
 * queries the registry to discover available providers and dispatch operations.
 */
export class CarrierRegistry {
  private providers = new Map<string, CarrierProvider>();

  /** Register a carrier provider */
  register(provider: CarrierProvider): void {
    if (this.providers.has(provider.name)) {
      throw new Error(
        `Carrier provider '${provider.name}' is already registered`,
      );
    }
    this.providers.set(provider.name, provider);
  }

  /** Get a specific carrier provider by name */
  get(name: string): CarrierProvider {
    const provider = this.providers.get(name);
    if (!provider) {
      throw new CarrierError({
        code: CarrierErrorCode.CARRIER_NOT_FOUND,
        message: `Carrier '${name}' is not registered`,
      });
    }
    return provider;
  }

  /** Get all registered carrier providers */
  getAll(): CarrierProvider[] {
    return Array.from(this.providers.values());
  }

  /** Check if a carrier is registered */
  has(name: string): boolean {
    return this.providers.has(name);
  }

  /** Remove a carrier provider and dispose its resources */
  unregister(name: string): boolean {
    const provider = this.providers.get(name);
    if (provider?.dispose) {
      provider.dispose();
    }
    return this.providers.delete(name);
  }
}
