import { WristbandM2MAuthConfig, WristbandM2MClient } from './types';
import { WristbandM2MClientImpl } from './wristband-m2m-client';

/**
 * Creates and returns a new Wristband M2M authentication client.
 *
 * @param config - Configuration options for the client.
 * @returns A {@link WristbandM2MClient} instance.
 *
 * @example
 * ```ts
 * const client = createWristbandM2MClient({
 *   clientId: process.env.CLIENT_ID!,
 *   clientSecret: process.env.CLIENT_SECRET!,
 *   wristbandApplicationVanityDomain: process.env.APPLICATION_VANITY_DOMAIN!,
 * });
 *
 * const token = await client.getToken();
 * ```
 */
export function createWristbandM2MClient(config: WristbandM2MAuthConfig): WristbandM2MClient {
  return new WristbandM2MClientImpl(config);
}
