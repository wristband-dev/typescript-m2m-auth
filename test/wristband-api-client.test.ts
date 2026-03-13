import { fetchM2MToken } from '../src/wristband-api-client';
import { TokenRequestError } from '../src/types';
import { WristbandM2MAuthConfig } from '../src/types';

const config: WristbandM2MAuthConfig = {
  clientId: 'test-client-id',
  clientSecret: 'test-client-secret',
  wristbandApplicationVanityDomain: 'test.wristband.dev',
};

const mockTokenResponse = {
  access_token: 'test-access-token',
  expires_in: 3600,
  token_type: 'Bearer',
};

describe('fetchM2MToken', () => {
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('request construction', () => {
    test('builds the correct URL from the vanity domain', async () => {
      fetchSpy.mockResolvedValueOnce({
        ok: true,
        json: async () => mockTokenResponse,
      } as Response);

      await fetchM2MToken(config);

      expect(fetchSpy).toHaveBeenCalledWith(
        'https://test.wristband.dev/api/v1/oauth2/token',
        expect.any(Object)
      );
    });

    test('sets the correct Authorization header with Base64-encoded credentials', async () => {
      fetchSpy.mockResolvedValueOnce({
        ok: true,
        json: async () => mockTokenResponse,
      } as Response);

      await fetchM2MToken(config);

      const expectedCredentials = btoa('test-client-id:test-client-secret');
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: `Basic ${expectedCredentials}`,
          }),
        })
      );
    });

    test('sets Content-Type to application/x-www-form-urlencoded', async () => {
      fetchSpy.mockResolvedValueOnce({
        ok: true,
        json: async () => mockTokenResponse,
      } as Response);

      await fetchM2MToken(config);

      expect(fetchSpy).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            'Content-Type': 'application/x-www-form-urlencoded',
          }),
        })
      );
    });

    test('sends grant_type=client_credentials as the request body', async () => {
      fetchSpy.mockResolvedValueOnce({
        ok: true,
        json: async () => mockTokenResponse,
      } as Response);

      await fetchM2MToken(config);

      expect(fetchSpy).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          method: 'POST',
          body: 'grant_type=client_credentials',
        })
      );
    });
  });

  describe('response parsing', () => {
    test('returns access_token and expires_in from the response', async () => {
      fetchSpy.mockResolvedValueOnce({
        ok: true,
        json: async () => mockTokenResponse,
      } as Response);

      const result = await fetchM2MToken(config);

      expect(result.access_token).toBe('test-access-token');
      expect(result.expires_in).toBe(3600);
    });

    test('returns token_type from the response', async () => {
      fetchSpy.mockResolvedValueOnce({
        ok: true,
        json: async () => mockTokenResponse,
      } as Response);

      const result = await fetchM2MToken(config);

      expect(result.token_type).toBe('Bearer');
    });

    test('defaults token_type to Bearer when not present in response', async () => {
      fetchSpy.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: 'test-access-token', expires_in: 3600 }),
      } as Response);

      const result = await fetchM2MToken(config);

      expect(result.token_type).toBe('Bearer');
    });
  });

  describe('error handling', () => {
    test('throws TokenRequestError with status code on non-ok response', async () => {
      fetchSpy.mockResolvedValueOnce({
        ok: false,
        status: 401,
      } as Response);

      const error = await fetchM2MToken(config).catch((e) => e);
      expect(error).toBeInstanceOf(TokenRequestError);
      expect(error.status).toBe(401);
    });

    test('throws TokenRequestError with 500 status on server error', async () => {
      fetchSpy.mockResolvedValueOnce({
        ok: false,
        status: 500,
      } as Response);

      const error = await fetchM2MToken(config).catch((e) => e);
      expect(error).toBeInstanceOf(TokenRequestError);
      expect(error.status).toBe(500);
    });

    test('propagates network errors', async () => {
      fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));

      await expect(fetchM2MToken(config)).rejects.toThrow('Failed to fetch');
    });
  });
});
