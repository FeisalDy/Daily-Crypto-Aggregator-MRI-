export async function fetchWithRetry<T>(
  url: string,
  options: RequestInit = {},
  retries: number = 2,
  delayMs: number = 500
): Promise<T> {
  for (let i = 0; i <= retries; i++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      const res = await fetch(url, {
        ...options,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);

      return (await res.json()) as T;
    } catch (err) {
      clearTimeout(timeoutId);
      console.warn(`Attempt ${i + 1} failed for ${url}:`, err);

      if (i === retries)
        throw new Error(
          `Failed to fetch ${url} after ${retries} retries: ${err}`
        );

      await new Promise((resolve) =>
        setTimeout(resolve, delayMs * Math.pow(2, i))
      );
    }
  }

  throw new Error("Unreachable");
}
