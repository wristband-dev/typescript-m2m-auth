import { TokenRequestError, WristbandM2MAuthConfig, WristbandM2MClient } from './types';
import { fetchM2MToken } from './wristband-api-client';
import { MAX_RETRIES, RETRY_DELAY_MS, TOKEN_EXPIRATION_BUFFER_SECONDS } from './constants';
import { sleep } from './utils';

function validateConfig(config: WristbandM2MAuthConfig): void {
  if (!config.clientId || !config.clientId.trim()) {
    throw new Error('clientId is required');
  }
  if (!config.clientSecret || !config.clientSecret.trim()) {
    throw new Error('clientSecret is required');
  }
  if (!config.wristbandApplicationVanityDomain || !config.wristbandApplicationVanityDomain.trim()) {
    throw new Error('wristbandApplicationVanityDomain is required');
  }
  if (config.tokenExpirationBuffer !== undefined && config.tokenExpirationBuffer < 0) {
    throw new Error('tokenExpirationBuffer cannot be negative');
  }
  if (config.backgroundTokenRefreshInterval !== undefined && config.backgroundTokenRefreshInterval < 60) {
    throw new Error('backgroundTokenRefreshInterval must be at least 60 seconds');
  }
}

/**
 * Concrete implementation of {@link WristbandM2MClient}.
 *
 * Not exported: consumers should use {@link createWristbandM2MClient} to obtain an instance
 * and type references as {@link WristbandM2MClient}.
 */
export class WristbandM2MClientImpl implements WristbandM2MClient {
  private readonly config: WristbandM2MAuthConfig;
  private readonly tokenExpirationBuffer: number;

  private cachedToken: string = '';
  private tokenExpiration: number = 0;
  private refreshPromise: Promise<void> | null = null;

  constructor(config: WristbandM2MAuthConfig) {
    validateConfig(config);
    this.config = config;
    this.tokenExpirationBuffer = config.tokenExpirationBuffer ?? TOKEN_EXPIRATION_BUFFER_SECONDS;

    if (config.backgroundTokenRefreshInterval !== undefined) {
      this.scheduleBackgroundRefresh(config.backgroundTokenRefreshInterval * 1000);
    }
  }

  /**
   * Retrieve a valid access token, refreshing if expired or missing.
   *
   * @returns A valid Bearer access token string.
   * @throws {Error} If the token request fails with a non-retryable error or all retries are exhausted.
   */
  async getToken(): Promise<string> {
    await this.refreshToken();
    return this.cachedToken;
  }

  /**
   * Clear the cached access token, forcing the next call to fetch a fresh one.
   * Call this when a downstream API returns a 401 to ensure a fresh token is
   * fetched on the next request.
   */
  clearToken(): void {
    this.cachedToken = '';
    this.tokenExpiration = 0;
  }

  // ------------------------------------------------------------------
  // Internal helpers
  // ------------------------------------------------------------------

  private isTokenValid(): boolean {
    return !!this.cachedToken && Date.now() < this.tokenExpiration;
  }

  private async refreshToken(): Promise<void> {
    // Fast path: token still valid, no refresh needed
    if (this.isTokenValid()) {
      return;
    }

    // If a refresh is already in flight, wait for it rather than firing a second request
    if (this.refreshPromise) {
      await this.refreshPromise;
      return;
    }

    this.refreshPromise = this.doRefresh().finally(() => {
      this.refreshPromise = null;
    });

    await this.refreshPromise;
  }

  private async doRefresh(): Promise<void> {
    // Double-checked locking: another caller may have refreshed while we were waiting
    if (this.isTokenValid()) {
      return;
    }

    let lastError: TokenRequestError | null = null;
    let attempt = 1;

    while (attempt <= MAX_RETRIES) {
      try {
        // eslint-disable-next-line no-await-in-loop
        const tokenResponse = await fetchM2MToken(this.config);
        this.tokenExpiration = Date.now() + (tokenResponse.expires_in - this.tokenExpirationBuffer) * 1000;
        this.cachedToken = tokenResponse.access_token;
        return;
      } catch (err) {
        if (err instanceof TokenRequestError && err.status >= 500) {
          lastError = err;
          if (attempt < MAX_RETRIES) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(RETRY_DELAY_MS);
          }
          attempt += 1;
        } else {
          throw err;
        }
      }
    }

    if (lastError) {
      throw lastError;
    }
  }

  // private async doRefresh(): Promise<void> {
  //   // Double-checked locking: another caller may have refreshed while we were waiting
  //   if (this.isTokenValid()) {
  //     return;
  //   }

  //   let lastError: TokenRequestError | null = null;

  //   for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
  //     try {
  //       const tokenResponse = await fetchM2MToken(this.config);

  //       // Apply expiration buffer. If expires_in <= buffer, use the buffer as fallback
  //       // so the token is immediately considered expired, forcing a fresh fetch every call.
  //       // If expires_in <= buffer, this resolves to a past timestamp, meaning
  //       // _isTokenValid() will always return false and every call will fetch a fresh token.
  //       // This is the correct safe behavior for tokens with very short lifetimes.
  //       this.tokenExpiration = Date.now() + (tokenResponse.expires_in - this.tokenExpirationBuffer) * 1000;
  //       this.cachedToken = tokenResponse.access_token;
  //       return;
  //     } catch (err) {
  //       // Only retry on 5xx errors
  //       if (err instanceof TokenRequestError && err.status >= 500) {
  //         lastError = err;
  //         if (attempt < MAX_RETRIES) {
  //           await sleep(RETRY_DELAY_MS);
  //         }
  //         continue;
  //       }

  //       // All other errors (4xx, network, etc.) fail immediately
  //       throw err;
  //     }
  //   }

  //   // All retries exhausted
  //   if (lastError) {
  //     throw lastError;
  //   }
  // }

  private scheduleBackgroundRefresh(intervalMs: number): void {
    const refresh = async () => {
      try {
        await this.refreshToken();
      } catch (err) {
        // Background refresh failures are silently swallowed. The next
        // foreground getToken() call will retry if the token is still invalid.
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (setTimeout(refresh, intervalMs) as any).unref?.();
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (setTimeout(refresh, intervalMs) as any).unref?.();
  }
}
