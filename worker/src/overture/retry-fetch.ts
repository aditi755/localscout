// fetch with retries + backoff for flaky connections to cloud storage.
export const retryFetch: typeof fetch = async (input, init) => {
  const attempts = 6;
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(input, init);
      if (res.status >= 500 && i < attempts) throw new Error(`HTTP ${res.status}`);
      return res;
    } catch (e) {
      if (i >= attempts) throw e;
      const wait = Math.min(30_000, 1000 * 2 ** i);
      console.warn(`\n  network error (${(e as Error).message}); retry ${i}/${attempts - 1} in ${wait / 1000}s`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
};
