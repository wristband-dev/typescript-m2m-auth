import { TokenRequestError, TokenResponse, WristbandM2MAuthConfig } from './types';
import { FORM_URLENCODED_MEDIA_TYPE, JSON_MEDIA_TYPE, TOKEN_PATH } from './constants';

function buildBaseUrl(config: WristbandM2MAuthConfig): string {
  return `https://${config.wristbandApplicationVanityDomain}`;
}

function buildAuthHeader(config: WristbandM2MAuthConfig): string {
  const credentials = `${config.clientId}:${config.clientSecret}`;
  const encoded = btoa(credentials);
  return `Basic ${encoded}`;
}

function parseTokenResponse(data: Record<string, unknown>): TokenResponse {
  return {
    access_token: data.access_token as string,
    expires_in: data.expires_in as number,
    token_type: (data.token_type as string | undefined) ?? 'Bearer',
  };
}

export async function fetchM2MToken(config: WristbandM2MAuthConfig): Promise<TokenResponse> {
  const response = await fetch(`${buildBaseUrl(config)}${TOKEN_PATH}`, {
    method: 'POST',
    headers: {
      Authorization: buildAuthHeader(config),
      'Content-Type': FORM_URLENCODED_MEDIA_TYPE,
      Accept: JSON_MEDIA_TYPE,
    },
    body: 'grant_type=client_credentials',
  });

  if (!response.ok) {
    throw new TokenRequestError(response.status);
  }

  const data = (await response.json()) as Record<string, unknown>;
  return parseTokenResponse(data);
}
