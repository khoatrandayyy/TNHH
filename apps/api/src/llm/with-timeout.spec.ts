import { LLM_TIMEOUT_MS, withTimeout } from './with-timeout';

describe('withTimeout (NFR-08)', () => {
  afterEach(() => jest.useRealTimers());

  it('returns the result of a call that answers in time', async () => {
    await expect(withTimeout(async () => 'ok')).resolves.toBe('ok');
  });

  it('gives up after the limit and aborts the call', async () => {
    jest.useFakeTimers();
    let signal: AbortSignal | undefined;
    const pending = withTimeout((s) => {
      signal = s;
      return new Promise<string>(() => undefined);
    });
    const assertion = expect(pending).rejects.toThrow('9 giây');
    await jest.advanceTimersByTimeAsync(LLM_TIMEOUT_MS);
    await assertion;
    expect(signal?.aborted).toBe(true);
  });
});
