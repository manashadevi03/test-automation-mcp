// Checks one API from config.json. The address never comes from the AI.
export async function checkApi({ url, slowAfterMs = 1000, timeoutMs = 5000 }) {
  const started = performance.now();
  try {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
    await res.body?.cancel();
    const ms = Math.round(performance.now() - started);
    if (res.status < 200 || res.status > 299) return { state: 'DOWN', detail: `answered ${res.status} in ${ms} ms` };
    if (ms > slowAfterMs) return { state: 'SLOW', detail: `answered ${res.status} in ${ms} ms, limit is ${slowAfterMs} ms` };
    return { state: 'UP', detail: `answered ${res.status} in ${ms} ms` };
  } catch (err) {
    const why = err.name === 'TimeoutError' ? `no answer after ${timeoutMs} ms` : err.cause?.code || err.cause?.message || err.message;
    return { state: 'DOWN', detail: why };
  }
}
