/**
 * HTTP client abstraction.
 *
 * Provides a simple, testable interface over the network layer. In production
 * this wraps Node's built-in fetch API. In tests, a mock implementation can
 * be injected to return pre-defined responses without making real HTTP calls.
 */

export interface HttpRequestConfig {
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  headers?: Record<string, string>;
  /** String for form-encoded, object for JSON bodies */
  body?: string | Record<string, unknown>;
  /** Request timeout in milliseconds */
  timeout?: number;
}

export interface HttpResponse<T = unknown> {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  data: T;
}

export interface HttpClient {
  request<T = unknown>(config: HttpRequestConfig): Promise<HttpResponse<T>>;
}

/**
 * Default HTTP client using Node's native fetch API.
 * Supports JSON and form-encoded bodies, configurable timeouts,
 * and automatic response parsing.
 */
export class FetchHttpClient implements HttpClient {
  async request<T = unknown>(config: HttpRequestConfig): Promise<HttpResponse<T>> {
    const { url, method, headers = {}, body, timeout } = config;

    const controller = new AbortController();
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    if (timeout) {
      timeoutId = setTimeout(() => controller.abort(), timeout);
    }

    try {
      // Serialize the body
      const serializedBody = body
        ? typeof body === 'string'
          ? body
          : JSON.stringify(body)
        : undefined;

      // Default to JSON content type for object bodies
      if (body && typeof body !== 'string' && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }

      const response = await fetch(url, {
        method,
        headers,
        body: serializedBody,
        signal: controller.signal,
      });

      // Convert response headers to a plain object
      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        responseHeaders[key] = value;
      });

      // Parse response body based on content type
      let data: T;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        data = (await response.json()) as T;
      } else {
        data = (await response.text()) as unknown as T;
      }

      return {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
        data,
      };
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
  }
}
