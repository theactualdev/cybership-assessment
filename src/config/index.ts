import 'dotenv/config';

/**
 * Application configuration.
 *
 * All values come from environment variables — nothing is hardcoded.
 * Missing required variables throw immediately at startup with a clear message.
 */

export interface AppConfig {
  ups: UpsEnvConfig;
  requestTimeoutMs: number;
  logLevel: string;
}

export interface UpsEnvConfig {
  clientId: string;
  clientSecret: string;
  baseUrl: string;
  accountNumber?: string;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optionalEnv(name: string, defaultValue: string): string {
  return process.env[name] ?? defaultValue;
}

export function loadConfig(): AppConfig {
  return {
    ups: {
      clientId: requireEnv('UPS_CLIENT_ID'),
      clientSecret: requireEnv('UPS_CLIENT_SECRET'),
      baseUrl: optionalEnv('UPS_BASE_URL', 'https://onlinetools.ups.com'),
      accountNumber: process.env['UPS_ACCOUNT_NUMBER'],
    },
    requestTimeoutMs: parseInt(optionalEnv('REQUEST_TIMEOUT_MS', '10000'), 10),
    logLevel: optionalEnv('LOG_LEVEL', 'info'),
  };
}
