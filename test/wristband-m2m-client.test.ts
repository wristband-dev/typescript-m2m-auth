import { createWristbandM2MClient } from '../src/factory';
import { TokenRequestError } from '../src/types';
import * as utils from '../src/utils';

const VANITY_DOMAIN = 'test.wristband.dev';
const CLIENT_ID = 'test-client-id';
const CLIENT_SECRET = 'test-client-secret';

const BASE_CONFIG = {
  clientId: CLIENT_ID,
  clientSecret: CLIENT_SECRET,
  wristbandApplicationVanityDomain: VANITY_DOMAIN,
};

const mockTokenResponse = {
  access_token: 'test-access-token',
  expires_in: 3600,
  token_type: 'Bearer',
};

describe('WristbandM2MClient', () => {
  let fetchSpy: jest.SpyInstance;
  let sleepSpy: jest.SpyInstance;

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, 'fetch');
    // Mock sleep to resolve immediately — no timers involved
    sleepSpy = jest.spyOn(utils, 'sleep').mockResolvedValue();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ------------------------------------------------------------------
  // Config validation
  // ------------------------------------------------------------------

  describe('config validation', () => {
    test('throws if clientId is empty', () => {
      expect(() => createWristbandM2MClient({ ...BASE_CONFIG, clientId: '' })).toThrow('clientId is required');
    });

    test('throws if clientId is whitespace', () => {
      expect(() => createWristbandM2MClient({ ...BASE_CONFIG, clientId: '   ' })).toThrow('clientId is required');
    });

    test('throws if clientSecret is empty', () => {
      expect(() => createWristbandM2MClient({ ...BASE_CONFIG, clientSecret: '' })).toThrow('clientSecret is required');
    });

    test('throws if wristbandApplicationVanityDomain is empty', () => {
      expect(() => createWristbandM2MClient({ ...BASE_CONFIG, wristbandApplicationVanityDomain: '' })).toThrow(
        'wristbandApplicationVanityDomain is required'
      );
    });

    test('throws if tokenExpirationBuffer is negative', () => {
      expect(() => createWristbandM2MClient({ ...BASE_CONFIG, tokenExpirationBuffer: -1 })).toThrow(
        'tokenExpirationBuffer cannot be negative'
      );
    });

    test('throws if backgroundTokenRefreshInterval is less than 60', () => {
      expect(() => createWristbandM2MClient({ ...BASE_CONFIG, backgroundTokenRefreshInterval: 59 })).toThrow(
        'backgroundTokenRefreshInterval must be at least 60 seconds'
      );
    });

    test('constructs with minimal valid config', () => {
      expect(() => createWristbandM2MClient(BASE_CONFIG)).not.toThrow();
    });

    test('constructs with full valid config', () => {
      expect(() =>
        createWristbandM2MClient({
          ...BASE_CONFIG,
          tokenExpirationBuffer: 30,
          backgroundTokenRefreshInterval: 120,
        })
      ).not.toThrow();
    });

    test('accepts tokenExpirationBuffer of 0', () => {
      expect(() => createWristbandM2MClient({ ...BASE_CONFIG, tokenExpirationBuffer: 0 })).not.toThrow();
    });

    test('accepts backgroundTokenRefreshInterval of exactly 60', () => {
      expect(() => createWristbandM2MClient({ ...BASE_CONFIG, backgroundTokenRefreshInterval: 60 })).not.toThrow();
    });
  });

  // ------------------------------------------------------------------
  // Token fetching
  // ------------------------------------------------------------------

  describe('token fetching', () => {
    test('first call fetches and returns the access token', async () => {
      fetchSpy.mockResolvedValueOnce({
        ok: true,
        json: async () => mockTokenResponse,
      } as Response);

      const client = createWristbandM2MClient(BASE_CONFIG);
      expect(await client.getToken()).toBe('test-access-token');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    test('second call returns cached token without fetching again', async () => {
      fetchSpy.mockResolvedValue({
        ok: true,
        json: async () => mockTokenResponse,
      } as Response);

      const client = createWristbandM2MClient(BASE_CONFIG);
      await client.getToken();
      await client.getToken();

      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    test('clearToken forces a fresh fetch on the next call', async () => {
      fetchSpy
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ ...mockTokenResponse, access_token: 'first-token' }),
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ ...mockTokenResponse, access_token: 'second-token' }),
        } as Response);

      const client = createWristbandM2MClient(BASE_CONFIG);
      expect(await client.getToken()).toBe('first-token');
      client.clearToken();
      expect(await client.getToken()).toBe('second-token');
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });
  });

  // ------------------------------------------------------------------
  // Expiration buffer — mock Date.now() to simulate time passing
  // ------------------------------------------------------------------

  describe('expiration buffer', () => {
    test('returns cached token when not yet expired', async () => {
      const now = 1_000_000_000_000;
      const dateSpy = jest.spyOn(Date, 'now').mockReturnValue(now);

      fetchSpy.mockResolvedValue({ ok: true, json: async () => mockTokenResponse } as Response);

      const client = createWristbandM2MClient(BASE_CONFIG); // default buffer: 60s
      await client.getToken();

      // 1ms before buffered expiry — token should still be valid
      dateSpy.mockReturnValue(now + (3600 - 60) * 1000 - 1);
      await client.getToken();

      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    test('fetches new token after buffered expiry', async () => {
      const now = 1_000_000_000_000;
      const dateSpy = jest.spyOn(Date, 'now').mockReturnValue(now);

      fetchSpy.mockResolvedValue({ ok: true, json: async () => mockTokenResponse } as Response);

      const client = createWristbandM2MClient(BASE_CONFIG); // default buffer: 60s
      await client.getToken();

      // 1ms past buffered expiry — token should be stale
      dateSpy.mockReturnValue(now + (3600 - 60) * 1000 + 1);
      await client.getToken();

      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    test('applies a custom tokenExpirationBuffer', async () => {
      const now = 1_000_000_000_000;
      const dateSpy = jest.spyOn(Date, 'now').mockReturnValue(now);

      fetchSpy.mockResolvedValue({ ok: true, json: async () => mockTokenResponse } as Response);

      const client = createWristbandM2MClient({ ...BASE_CONFIG, tokenExpirationBuffer: 120 });
      await client.getToken();

      // 1ms past the 120s buffered expiry
      dateSpy.mockReturnValue(now + (3600 - 120) * 1000 + 1);
      await client.getToken();

      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    test('token with expires_in <= buffer is always considered expired', async () => {
      fetchSpy.mockResolvedValue({
        ok: true,
        json: async () => ({ ...mockTokenResponse, expires_in: 30 }),
      } as Response);

      // buffer=60, expires_in=30 → expiration timestamp is always in the past
      const client = createWristbandM2MClient({ ...BASE_CONFIG, tokenExpirationBuffer: 60 });
      await client.getToken();
      await client.getToken();

      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });
  });

  // ------------------------------------------------------------------
  // Retry logic — sleep is mocked to resolve immediately
  // ------------------------------------------------------------------

  describe('retry logic', () => {
    test('retries up to 3 attempts on 5xx errors then throws', async () => {
      fetchSpy.mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({}),
      } as Response);

      const client = createWristbandM2MClient(BASE_CONFIG);
      await expect(client.getToken()).rejects.toThrow(TokenRequestError);
      expect(fetchSpy).toHaveBeenCalledTimes(3);
      expect(sleepSpy).toHaveBeenCalledTimes(2); // sleep between attempts 1→2 and 2→3
    });

    test('succeeds on the second attempt after a 5xx', async () => {
      fetchSpy
        .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) } as Response)
        .mockResolvedValueOnce({ ok: true, json: async () => mockTokenResponse } as Response);

      const client = createWristbandM2MClient(BASE_CONFIG);
      expect(await client.getToken()).toBe('test-access-token');
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(sleepSpy).toHaveBeenCalledTimes(1);
    });

    test('does not retry on 4xx errors', async () => {
      fetchSpy.mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({}),
      } as Response);

      const client = createWristbandM2MClient(BASE_CONFIG);
      await expect(client.getToken()).rejects.toThrow(TokenRequestError);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(sleepSpy).not.toHaveBeenCalled();
    });

    test('does not retry on network errors', async () => {
      fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));

      const client = createWristbandM2MClient(BASE_CONFIG);
      await expect(client.getToken()).rejects.toThrow('Failed to fetch');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(sleepSpy).not.toHaveBeenCalled();
    });
  });

  // ------------------------------------------------------------------
  // Concurrency
  // ------------------------------------------------------------------

  describe('concurrency', () => {
    test('concurrent getToken() calls result in exactly one fetch', async () => {
      fetchSpy.mockResolvedValue({
        ok: true,
        json: async () => mockTokenResponse,
      } as Response);

      const client = createWristbandM2MClient(BASE_CONFIG);
      const [t1, t2, t3] = await Promise.all([client.getToken(), client.getToken(), client.getToken()]);

      expect(t1).toBe('test-access-token');
      expect(t2).toBe('test-access-token');
      expect(t3).toBe('test-access-token');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    test('second caller reuses token fetched by first caller (double-checked lock)', async () => {
      // Simulate two callers hitting _doRefresh: first populates the token,
      // second should hit the fast-path check at the top of _doRefresh and return.
      let resolveFetch!: (value: Response) => void;
      const blockedFetch = new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      });

      fetchSpy.mockReturnValueOnce(blockedFetch);

      const client = createWristbandM2MClient(BASE_CONFIG);

      // Start two concurrent calls — both will queue on _refreshPromise
      const p1 = client.getToken();
      const p2 = client.getToken();

      // Unblock the fetch
      resolveFetch({ ok: true, json: async () => mockTokenResponse } as Response);

      const [t1, t2] = await Promise.all([p1, p2]);
      expect(t1).toBe('test-access-token');
      expect(t2).toBe('test-access-token');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
  });

  // ------------------------------------------------------------------
  // Background refresh — spy on setTimeout, no fake timers needed
  // ------------------------------------------------------------------

  describe('background refresh', () => {
    test('does not schedule a timer when backgroundTokenRefreshInterval is not set', () => {
      const setTimeoutSpy = jest.spyOn(globalThis, 'setTimeout');
      createWristbandM2MClient(BASE_CONFIG);
      expect(setTimeoutSpy).not.toHaveBeenCalled();
    });

    test('schedules a timer when backgroundTokenRefreshInterval is set', () => {
      const setTimeoutSpy = jest.spyOn(globalThis, 'setTimeout');
      createWristbandM2MClient({ ...BASE_CONFIG, backgroundTokenRefreshInterval: 120 });
      expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
      expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 120_000);
    });

    test('background refresh callback fetches a token and reschedules', async () => {
      fetchSpy.mockResolvedValue({ ok: true, json: async () => mockTokenResponse } as Response);

      let capturedCallback: (() => void) | null = null;
      let scheduleCount = 0;
      jest.spyOn(globalThis, 'setTimeout').mockImplementation((fn: any) => {
        capturedCallback = fn;
        scheduleCount++;
        return 0 as any;
      });

      createWristbandM2MClient({ ...BASE_CONFIG, backgroundTokenRefreshInterval: 120 });
      expect(scheduleCount).toBe(1);

      capturedCallback!();
      await new Promise(process.nextTick);

      expect(scheduleCount).toBe(2);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    test('background refresh callback swallows errors and still reschedules', async () => {
      fetchSpy.mockRejectedValue(new Error('network failure'));

      let capturedCallback: (() => void) | null = null;
      let scheduleCount = 0;
      jest.spyOn(globalThis, 'setTimeout').mockImplementation((fn: any) => {
        capturedCallback = fn;
        scheduleCount++;
        return 0 as any;
      });

      createWristbandM2MClient({ ...BASE_CONFIG, backgroundTokenRefreshInterval: 120 });
      expect(scheduleCount).toBe(1);

      capturedCallback!();
      await new Promise(process.nextTick);

      expect(scheduleCount).toBe(2);
    });
  });
});
