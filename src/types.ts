/**
 * Configuration for the Wristband M2M authentication client.
 *
 * @param clientId - The client ID of the Wristband M2M OAuth2 client.
 * @param clientSecret - The client secret of the Wristband M2M OAuth2 client.
 * @param wristbandApplicationVanityDomain - The vanity domain of the Wristband application.
 * @param tokenExpirationBuffer - Seconds to subtract from the token expiration to ensure early
 *   refresh. Defaults to 60 seconds. Must be >= 0.
 * @param backgroundTokenRefreshInterval - How often (in seconds) to proactively refresh the token
 *   in the background. If undefined, background refresh is disabled. Minimum is 60 seconds.
 */
export interface WristbandM2MAuthConfig {
  clientId: string;
  clientSecret: string;
  wristbandApplicationVanityDomain: string;
  tokenExpirationBuffer?: number;
  backgroundTokenRefreshInterval?: number;
}

/**
 * Public interface for the Wristband M2M authentication client.
 *
 * Handles token acquisition, in-memory caching, automatic expiration-based
 * refresh, and optional background refresh at a configurable interval.
 *
 * Use {@link createWristbandM2MClient} to obtain an instance. Type all references
 * to the client as `WristbandM2MClient` rather than the concrete implementation class.
 *
 * @example
 * ```ts
 * const client = createWristbandM2MClient({
 *   clientId: 'your-client-id',
 *   clientSecret: 'your-client-secret',
 *   wristbandApplicationVanityDomain: 'your-domain.wristband.dev',
 * });
 *
 * const token = await client.getToken();
 * ```
 */
export interface WristbandM2MClient {
  /**
   * Returns a valid access token, fetching a new one if the cache is empty or expired.
   * Concurrent calls while a fetch is in flight are coalesced — only one HTTP request
   * is made regardless of how many callers are waiting. Retries up to 3 times on 5xx
   * errors with 100ms between attempts. Fails immediately on 4xx or network errors.
   *
   * @returns A valid Bearer access token string.
   * @throws {Error} If the token request fails with a non-retryable error or all retries are exhausted.
   */
  getToken(): Promise<string>;

  /**
   * Clears the cached access token, forcing the next {@link getToken} call to fetch a fresh one.
   * Call this when a downstream API returns a 401 to recover from a revoked or prematurely
   * expired token.
   */
  clearToken(): void;
}

/**
 * Represents the token response from the Wristband token endpoint.
 * For internal use only.
 */
export interface TokenResponse {
  access_token: string;
  expires_in: number;
  token_type?: string;
}

/**
 * Error thrown when the Wristband token endpoint returns a non-2xx HTTP response.
 * For internal use only.
 */
export class TokenRequestError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Token request failed with status ${status}`);
    this.name = 'TokenRequestError';
    this.status = status;
  }
}
