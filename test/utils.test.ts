import { sleep } from '../src/utils';

describe('sleep', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('resolves after the specified delay', async () => {
    const promise = sleep(50);
    jest.advanceTimersByTime(50);
    await expect(promise).resolves.toBeUndefined();
  });

  test('resolves immediately for 0ms', async () => {
    const promise = sleep(0);
    jest.advanceTimersByTime(0);
    await expect(promise).resolves.toBeUndefined();
  });
});
