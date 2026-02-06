/**
 * Simple CLI demo for the Cybership Carrier Integration Service.
 *
 * Usage:
 *   npx tsx cli.ts
 *
 * Note: Without valid UPS credentials in .env, this will fail with an auth error.
 * See the test suite for full demonstration with stubbed responses.
 */

import { loadConfig } from './src/config/index';
import { FetchHttpClient } from './src/http/client';
import { UpsProvider } from './src/carriers/ups/index';
import { CarrierRegistry } from './src/carriers/registry';
import { ShippingService } from './src/service/shipping-service';
import { CarrierError } from './src/domain/errors';
import type { RateRequest } from './src/domain/types';

async function main(): Promise<void> {
  console.log('Cybership Carrier Integration Service — CLI Demo\n');

  let config;
  try {
    config = loadConfig();
  } catch (error) {
    console.error('Configuration error:', (error as Error).message);
    console.error(
      'Make sure to copy .env.example to .env and fill in your credentials.\n',
    );
    process.exit(1);
  }

  const httpClient = new FetchHttpClient();
  const registry = new CarrierRegistry();
  registry.register(new UpsProvider(config.ups, httpClient));

  const service = new ShippingService(registry);

  const request: RateRequest = {
    origin: {
      name: 'Cybership Warehouse',
      addressLines: ['123 Main St'],
      city: 'Atlanta',
      stateProvinceCode: 'GA',
      postalCode: '30301',
      countryCode: 'US',
    },
    destination: {
      name: 'Customer',
      addressLines: ['456 Oak Ave', 'Suite 200'],
      city: 'New York',
      stateProvinceCode: 'NY',
      postalCode: '10001',
      countryCode: 'US',
    },
    packages: [
      {
        dimensions: { length: 10, width: 7, height: 5, unit: 'IN' },
        weight: { value: 7, unit: 'LBS' },
      },
    ],
  };

  const pkg = request.packages[0];
  console.log('Fetching rates from all carriers...');
  console.log(
    `  Origin:      ${request.origin.city}, ${request.origin.stateProvinceCode}`,
  );
  console.log(
    `  Destination: ${request.destination.city}, ${request.destination.stateProvinceCode}`,
  );
  console.log(
    `  Package:     ${pkg.dimensions.length}x${pkg.dimensions.width}x${pkg.dimensions.height} ${pkg.dimensions.unit}, ${pkg.weight.value} ${pkg.weight.unit}`,
  );
  console.log();

  try {
    const quotes = await service.getRates(request);

    console.log(`Found ${quotes.length} rate(s):\n`);
    for (const quote of quotes) {
      console.log(`  ${quote.serviceName} (${quote.carrier.toUpperCase()})`);
      console.log(
        `    Price:     ${quote.totalPrice.currency} $${quote.totalPrice.amount}`,
      );
      if (quote.estimatedDeliveryDays) {
        console.log(
          `    Delivery:  ${quote.estimatedDeliveryDays} business day(s)`,
        );
      }
      if (quote.guaranteedDelivery) {
        console.log(`    Guarantee: Yes`);
      }
      console.log();
    }
  } catch (error) {
    if (error instanceof CarrierError) {
      console.error(`\nCarrier Error [${error.code}]:`);
      console.error(`  Message:  ${error.message}`);
      if (error.carrier) console.error(`  Carrier:  ${error.carrier}`);
      if (error.httpStatus) console.error(`  HTTP:     ${error.httpStatus}`);
    } else {
      console.error('\nUnexpected error:', error);
    }
    process.exit(1);
  }
}

main();
