import type { HttpClient, HttpRequestConfig, HttpResponse } from '../../src/http/client';

/**
 * Mock HTTP client for testing.
 *
 * Queue responses (or errors) in order, then inspect captured requests
 * after test execution. Supports fluent chaining for clean test setup.
 */
export class MockHttpClient implements HttpClient {
  public requests: HttpRequestConfig[] = [];
  private responses: Array<HttpResponse | Error> = [];

  /** Queue a response (or error) to be returned for the next request */
  queueResponse(response: HttpResponse | Error): this {
    this.responses.push(response);
    return this;
  }

  /** Queue multiple responses at once */
  queueResponses(...responses: Array<HttpResponse | Error>): this {
    this.responses.push(...responses);
    return this;
  }

  /** Helper: create a successful JSON response */
  static jsonResponse<T>(data: T, status = 200): HttpResponse<T> {
    return {
      status,
      statusText: status === 200 ? 'OK' : `HTTP ${status}`,
      headers: { 'content-type': 'application/json' },
      data,
    };
  }

  async request<T>(config: HttpRequestConfig): Promise<HttpResponse<T>> {
    this.requests.push(config);
    const response = this.responses.shift();
    if (!response) {
      throw new Error(
        `MockHttpClient: No response queued for request to ${config.url}`,
      );
    }
    if (response instanceof Error) {
      throw response;
    }
    return response as HttpResponse<T>;
  }

  /** Get the Nth captured request (0-indexed) */
  getRequest(index: number): HttpRequestConfig {
    if (index >= this.requests.length) {
      throw new Error(
        `MockHttpClient: No request at index ${index}. Only ${this.requests.length} request(s) captured.`,
      );
    }
    return this.requests[index];
  }

  /** Reset captured requests and queued responses */
  reset(): void {
    this.requests = [];
    this.responses = [];
  }
}
