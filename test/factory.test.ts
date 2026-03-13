import { createWristbandM2MClient } from '../src/factory';
import { WristbandM2MClientImpl } from '../src/wristband-m2m-client';

const BASE_CONFIG = {
  clientId: 'test-client-id',
  clientSecret: 'test-client-secret',
  wristbandApplicationVanityDomain: 'test.wristband.dev',
};

describe('createWristbandM2MClient', () => {
  test('returns a WristbandM2MClientImpl instance', () => {
    const client = createWristbandM2MClient(BASE_CONFIG);
    expect(client).toBeInstanceOf(WristbandM2MClientImpl);
  });
});
