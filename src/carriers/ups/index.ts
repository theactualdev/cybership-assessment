import type { CarrierOperation, RateRequest, RateQuote } from '../../domain/types';
import type { CarrierProvider } from '../types';
import type { HttpClient } from '../../http/client';
import type { UpsEnvConfig } from '../../config/index';
import { createUpsConfig } from './config';
import { UpsAuthManager } from './auth';
import { UpsApiClient } from './client';
import { UpsRatingService } from './rating';

/**
 * UPS carrier provider.
 *
 * Implements the CarrierProvider interface for UPS shipping services.
 * Wires together the auth manager, API client, and operation services.
 */
export class UpsProvider implements CarrierProvider {
  readonly name = 'ups';
  readonly supportedOperations: CarrierOperation[] = ['rating'];

  private readonly authManager: UpsAuthManager;
  private readonly apiClient: UpsApiClient;
  private readonly ratingService: UpsRatingService;

  constructor(envConfig: UpsEnvConfig, httpClient: HttpClient) {
    const config = createUpsConfig(envConfig);
    this.authManager = new UpsAuthManager(config, httpClient);
    this.apiClient = new UpsApiClient(config, httpClient, this.authManager);
    this.ratingService = new UpsRatingService(this.apiClient, config);
  }

  async getRates(request: RateRequest): Promise<RateQuote[]> {
    return this.ratingService.getRates(request);
  }

  dispose(): void {
    this.authManager.clearToken();
  }
}
