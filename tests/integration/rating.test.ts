import { describe, it, expect, beforeEach } from 'vitest';
import { UpsProvider } from '../../src/carriers/ups/index';
import { ShippingService } from '../../src/service/shipping-service';
import { CarrierRegistry } from '../../src/carriers/registry';
import { MockHttpClient } from '../helpers/mock-http-client';
import {
  createOAuthTokenResponse,
  TEST_UPS_CONFIG,
  SAMPLE_RATE_REQUEST,
} from '../helpers/fixtures';
import upsRateResponse from '../fixtures/ups-rate-response.json';
import upsShopResponse from '../fixtures/ups-shop-response.json';
import type { RateRequest } from '../../src/domain/types';

describe('UPS Rating Integration', () => {
  let mockHttp: MockHttpClient;
  let service: ShippingService;

  beforeEach(() => {
    mockHttp = new MockHttpClient();
    const registry = new CarrierRegistry();
    registry.register(new UpsProvider(TEST_UPS_CONFIG, mockHttp));
    service = new ShippingService(registry);
  });

  // ── Rate Shopping (all services) ───────────────────────────────────────────

  describe('Rate Shopping (all services)', () => {
    it('should return normalized rate quotes for all available services', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(MockHttpClient.jsonResponse(upsShopResponse));

      const quotes = await service.getRates(SAMPLE_RATE_REQUEST);

      expect(quotes).toHaveLength(4);

      // Should be sorted by price (lowest first)
      for (let i = 1; i < quotes.length; i++) {
        expect(parseFloat(quotes[i].totalPrice.amount)).toBeGreaterThanOrEqual(
          parseFloat(quotes[i - 1].totalPrice.amount),
        );
      }

      // All quotes should be carrier-normalized
      for (const quote of quotes) {
        expect(quote.carrier).toBe('ups');
        expect(quote.totalPrice.currency).toBe('USD');
        expect(quote.serviceName).toBeTruthy();
        expect(quote.serviceCode).toBeTruthy();
      }
    });

    it('should correctly map UPS Ground service details', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(MockHttpClient.jsonResponse(upsShopResponse));

      const quotes = await service.getRates(SAMPLE_RATE_REQUEST);
      const ground = quotes.find((q) => q.serviceCode === '03');

      expect(ground).toBeDefined();
      expect(ground!.serviceName).toBe('UPS Ground');
      expect(ground!.totalPrice.amount).toBe('12.18');
      expect(ground!.guaranteedDelivery).toBe(true);
      expect(ground!.estimatedDeliveryDays).toBe(5);
    });

    it('should correctly map UPS Next Day Air service details', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(MockHttpClient.jsonResponse(upsShopResponse));

      const quotes = await service.getRates(SAMPLE_RATE_REQUEST);
      const nextDay = quotes.find((q) => q.serviceCode === '01');

      expect(nextDay).toBeDefined();
      expect(nextDay!.serviceName).toBe('UPS Next Day Air');
      expect(nextDay!.totalPrice.amount).toBe('42.67');
      expect(nextDay!.estimatedDeliveryDays).toBe(1);
    });
  });

  // ── Single Service Rate ────────────────────────────────────────────────────

  describe('Single Service Rate', () => {
    it('should use Rate endpoint when serviceLevel is specified', async () => {
      const request: RateRequest = {
        ...SAMPLE_RATE_REQUEST,
        serviceLevel: '03',
      };

      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(MockHttpClient.jsonResponse(upsRateResponse));

      const quotes = await service.getRates(request);

      expect(quotes).toHaveLength(1);
      expect(quotes[0].serviceCode).toBe('03');
      expect(quotes[0].totalPrice.amount).toBe('15.37');

      // Verify it used /Rate not /Shop
      const ratingReq = mockHttp.getRequest(1);
      expect(ratingReq.url).toContain('/Rate');
      expect(ratingReq.url).not.toContain('/Shop');
    });
  });

  // ── Request Building ───────────────────────────────────────────────────────

  describe('Request Building', () => {
    it('should build correct UPS API request payload from domain model', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(MockHttpClient.jsonResponse(upsShopResponse));

      await service.getRates(SAMPLE_RATE_REQUEST);

      const ratingReq = mockHttp.getRequest(1);
      const body = ratingReq.body as Record<string, unknown>;
      const shipment = (body as any).RateRequest.Shipment;

      // Verify shipper/origin mapping
      expect(shipment.Shipper.Address.City).toBe('Atlanta');
      expect(shipment.Shipper.Address.PostalCode).toBe('30301');
      expect(shipment.Shipper.Address.CountryCode).toBe('US');
      expect(shipment.Shipper.ShipperNumber).toBe('TEST123');

      // Verify destination mapping
      expect(shipment.ShipTo.Address.City).toBe('New York');
      expect(shipment.ShipTo.Address.PostalCode).toBe('10001');

      // Verify package mapping
      expect(shipment.Package).toHaveLength(1);
      const pkg = shipment.Package[0];
      expect(pkg.Dimensions.Length).toBe('10');
      expect(pkg.Dimensions.Width).toBe('7');
      expect(pkg.Dimensions.Height).toBe('5');
      expect(pkg.PackageWeight.Weight).toBe('7');
    });

    it('should include auth token in request headers', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse({ accessToken: 'my-bearer-token' }))
        .queueResponse(MockHttpClient.jsonResponse(upsShopResponse));

      await service.getRates(SAMPLE_RATE_REQUEST);

      const ratingReq = mockHttp.getRequest(1);
      expect(ratingReq.headers?.Authorization).toBe('Bearer my-bearer-token');
      expect(ratingReq.headers?.['Content-Type']).toBe('application/json');
    });

    it('should omit Service element when no serviceLevel specified (Shop)', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(MockHttpClient.jsonResponse(upsShopResponse));

      await service.getRates(SAMPLE_RATE_REQUEST);

      const body = mockHttp.getRequest(1).body as any;
      expect(body.RateRequest.Shipment.Service).toBeUndefined();
    });

    it('should include Service element when serviceLevel is specified (Rate)', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(MockHttpClient.jsonResponse(upsRateResponse));

      await service.getRates({ ...SAMPLE_RATE_REQUEST, serviceLevel: '03' });

      const body = mockHttp.getRequest(1).body as any;
      expect(body.RateRequest.Shipment.Service).toBeDefined();
      expect(body.RateRequest.Shipment.Service.Code).toBe('03');
    });

    it('should use Shop endpoint URL when no serviceLevel specified', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(MockHttpClient.jsonResponse(upsShopResponse));

      await service.getRates(SAMPLE_RATE_REQUEST);

      const ratingReq = mockHttp.getRequest(1);
      expect(ratingReq.url).toContain('/Shop');
    });
  });

  // ── Response Parsing ───────────────────────────────────────────────────────

  describe('Response Parsing', () => {
    it('should parse billing weight correctly', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(MockHttpClient.jsonResponse(upsRateResponse));

      const quotes = await service.getRates({
        ...SAMPLE_RATE_REQUEST,
        serviceLevel: '03',
      });

      expect(quotes[0].billingWeight).toEqual({ value: '7.0', unit: 'LBS' });
    });

    it('should separate transportation and service option charges', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(MockHttpClient.jsonResponse(upsRateResponse));

      const quotes = await service.getRates({
        ...SAMPLE_RATE_REQUEST,
        serviceLevel: '03',
      });

      expect(quotes[0].transportationPrice.amount).toBe('15.37');
      expect(quotes[0].serviceOptionsPrice.amount).toBe('0.00');
    });

    it('should extract warnings from rated shipment alerts', async () => {
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(MockHttpClient.jsonResponse(upsRateResponse));

      const quotes = await service.getRates({
        ...SAMPLE_RATE_REQUEST,
        serviceLevel: '03',
      });

      expect(quotes[0].warnings).toHaveLength(1);
      expect(quotes[0].warnings[0]).toContain('110971');
    });

    it('should handle both single-object and array alert formats', async () => {
      // UPS sometimes returns a single alert object instead of an array.
      // The shop fixture has single-object alerts on some entries.
      mockHttp
        .queueResponse(createOAuthTokenResponse())
        .queueResponse(MockHttpClient.jsonResponse(upsShopResponse));

      const quotes = await service.getRates(SAMPLE_RATE_REQUEST);

      // Should parse without errors regardless of alert format
      for (const quote of quotes) {
        expect(Array.isArray(quote.warnings)).toBe(true);
      }
    });
  });
});
