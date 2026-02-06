# Cybership Carrier Integration Service

A production-grade shipping carrier integration service built in TypeScript that wraps carrier APIs (starting with UPS) to provide normalized rate quotes.

## Architecture

```
src/
├── config/           # Environment-based configuration
├── domain/           # Carrier-agnostic models, errors, and validation
├── http/             # HTTP client abstraction (injectable for testing)
├── carriers/         # Carrier implementations (one folder per carrier)
│   ├── types.ts      # CarrierProvider interface
│   ├── registry.ts   # Dynamic carrier registration
│   └── ups/          # UPS-specific implementation
│       ├── auth.ts   #   OAuth 2.0 token management
│       ├── client.ts #   Authenticated HTTP client
│       ├── config.ts #   UPS constants and config
│       ├── mapper.ts #   Domain ↔ UPS type mapping
│       ├── rating.ts #   Rating API operation
│       └── types.ts  #   UPS API request/response shapes
└── service/          # ShippingService facade
```

### Key Design Decisions

1. **Provider Pattern** — Each carrier implements `CarrierProvider`, which can be registered dynamically in the `CarrierRegistry`. Adding FedEx means creating a `carriers/fedex/` folder — zero changes to UPS code or the service layer.

2. **Internal vs. External Types** — Domain types (`RateRequest`, `RateQuote`) are carrier-agnostic and are the only types external callers see. UPS-specific API types live exclusively in `carriers/ups/types.ts`. The `mapper.ts` module is the single boundary between the two.

3. **Auth Lifecycle** — `UpsAuthManager` handles the OAuth 2.0 client-credentials flow with:
   - Token caching and reuse until expiry
   - Proactive refresh 60 seconds before expiry
   - Concurrent request deduplication (only one refresh in-flight at a time)
   - Completely transparent to callers

4. **HTTP Abstraction** — The `HttpClient` interface decouples all carrier code from the transport layer. In production, `FetchHttpClient` wraps Node's native `fetch`. In tests, `MockHttpClient` returns pre-defined responses. This is what makes the integration tests possible without live API calls.

5. **Runtime Validation** — Zod schemas validate all input before any API call. Malformed requests are caught early with descriptive, structured error messages.

6. **Structured Errors** — All failures produce a `CarrierError` with a typed error code, HTTP status, carrier identifier, and serializable details. No swallowed exceptions.

7. **Concurrent Multi-Carrier Queries** — The `ShippingService` queries all registered carriers concurrently via `Promise.allSettled`, so a failure in one carrier doesn't block results from others.

### Adding a New Carrier

```typescript
// 1. Create carriers/fedex/ with types, auth, mapper, and rating modules

// 2. Implement CarrierProvider:
class FedexProvider implements CarrierProvider {
  readonly name = 'fedex';
  readonly supportedOperations: CarrierOperation[] = ['rating'];
  async getRates(request: RateRequest): Promise<RateQuote[]> { /* ... */ }
}

// 3. Register it:
registry.register(new FedexProvider(config.fedex, httpClient));

// 4. ShippingService automatically queries all registered carriers
const quotes = await service.getRates(request); // Returns UPS + FedEx quotes
```

### Adding a New Operation

```typescript
// 1. Add domain types (e.g., LabelRequest, Label)
// 2. Add the method to CarrierProvider interface
// 3. Implement in each carrier that supports it
// 4. Add to ShippingService facade
```

## Getting Started

### Prerequisites

- Node.js >= 18.0.0
- npm

### Installation

```bash
npm install
```

### Configuration

```bash
cp .env.example .env
# Edit .env with your UPS credentials (optional — tests use stubs)
```

### Running Tests

```bash
npm test
```

### CLI Demo

```bash
# Requires valid UPS credentials in .env
npx tsx cli.ts
```

## Testing Strategy

All integration tests use a `MockHttpClient` that returns realistic UPS API payloads (based on the UPS Rating API documentation) without making live calls. Tests cover:

- **Request building** — Domain models are correctly mapped to UPS API payloads
- **Response parsing** — UPS responses are normalized into domain-level rate quotes
- **Auth lifecycle** — Token acquisition, caching, expiry refresh, concurrent deduplication
- **Error paths** — Input validation, HTTP 4xx/5xx, timeouts, network failures, malformed responses
- **Error serialization** — Structured errors serialize cleanly to JSON

## What I Would Improve Given More Time

1. **Retry Logic** — Configurable retry with exponential backoff for transient failures (5xx, timeouts, rate limits).
2. **Logging** — Structured logging (e.g., Pino) with request/response tracing for observability.
3. **Response Caching** — Cache layer for identical rate requests within a TTL window.
4. **Client-Side Rate Limiting** — Proactively throttle requests to avoid carrier 429 responses.
5. **More Carriers** — Implement FedEx and USPS providers to fully validate the extensibility pattern.
6. **More Operations** — Add label purchase and tracking to prove the multi-operation architecture.
7. **API Layer** — Express/Fastify HTTP server with OpenAPI documentation.
8. **CI/CD** — GitHub Actions for automated testing, linting, and build verification.
9. **Metrics** — Request latency and error rate metrics for production monitoring.
10. **Negotiated Rates** — Support UPS negotiated/account-specific rates alongside published rates.
