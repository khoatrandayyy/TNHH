/** NFR-08: SV chờ tối đa ~10 giây; chừa 1 giây cho xác thực và đường mạng. */
export const LLM_TIMEOUT_MS = 9_000;

/** Chạy một lần gọi AI có giới hạn thời gian; quá hạn thì huỷ qua signal và throw. */
export function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>, timeoutMs = LLM_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`AI không kịp trả lời trong ${Math.round(timeoutMs / 1000)} giây`));
    }, timeoutMs);
  });
  return Promise.race([run(controller.signal), timeout]).finally(() => clearTimeout(timer));
}
