/**
 * Small fetch wrapper: timeouts, typed errors, one retry for transient
 * failures, honouring Retry-After for rate limits, and de-duplication of
 * identical in-flight GETs.
 */

export type ErrorKind = 'offline' | 'timeout' | 'rate-limit' | 'server' | 'client' | 'parse' | 'aborted';

export class HttpError extends Error {
  readonly kind: ErrorKind;
  readonly status: number | null;
  /** Seconds until retry is reasonable (rate limits). */
  readonly retryAfter: number | null;

  constructor(kind: ErrorKind, message: string, status: number | null = null, retryAfter: number | null = null) {
    super(message);
    this.name = 'HttpError';
    this.kind = kind;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export interface FetchJsonOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Retries for network/5xx errors (not 4xx). Default 1. */
  retries?: number;
  headers?: Record<string, string>;
}

const inflight = new Map<string, Promise<unknown>>();

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        reject(new HttpError('aborted', 'Request cancelled'));
      },
      { once: true },
    );
  });

function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const secs = Number(value);
  if (Number.isFinite(secs)) return Math.max(0, secs);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, Math.round((date - Date.now()) / 1000));
}

async function readReason(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { reason?: string; detail?: string; title?: string };
    return body.reason ?? body.detail ?? body.title ?? res.statusText;
  } catch {
    return res.statusText;
  }
}

async function attempt<T>(url: string, opts: FetchJsonOptions): Promise<T> {
  const timeout = AbortSignal.timeout(opts.timeoutMs ?? 10_000);
  const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
  let res: Response;
  try {
    res = await fetch(url, { signal, headers: opts.headers });
  } catch (err) {
    if (opts.signal?.aborted) throw new HttpError('aborted', 'Request cancelled');
    if (timeout.aborted) throw new HttpError('timeout', 'The weather service took too long to respond.');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new HttpError('offline', 'You appear to be offline.');
    }
    throw new HttpError('server', err instanceof Error ? err.message : 'Network error');
  }

  if (res.status === 429) {
    throw new HttpError(
      'rate-limit',
      'The weather service is receiving too many requests.',
      429,
      parseRetryAfter(res.headers.get('Retry-After')),
    );
  }
  if (res.status >= 500) throw new HttpError('server', `Service error (${res.status})`, res.status);
  if (!res.ok) throw new HttpError('client', await readReason(res), res.status);

  try {
    return (await res.json()) as T;
  } catch {
    throw new HttpError('parse', 'Received an unreadable response.', res.status);
  }
}

export async function fetchJson<T>(url: string, opts: FetchJsonOptions = {}): Promise<T> {
  // Share identical in-flight requests unless the caller wants its own cancellation.
  if (!opts.signal) {
    const existing = inflight.get(url);
    if (existing) return existing as Promise<T>;
  }
  const run = async (): Promise<T> => {
    const retries = opts.retries ?? 1;
    for (let i = 0; ; i++) {
      try {
        return await attempt<T>(url, opts);
      } catch (err) {
        const transient =
          err instanceof HttpError && (err.kind === 'server' || err.kind === 'timeout');
        if (!transient || i >= retries) throw err;
        await sleep(600 * 2 ** i + Math.random() * 300, opts.signal);
      }
    }
  };
  const promise = run();
  if (!opts.signal) {
    inflight.set(url, promise);
    promise.finally(() => inflight.delete(url)).catch(() => {});
  }
  return promise;
}

/** Human-friendly message for any error thrown by the data layer. */
export function describeError(err: unknown): string {
  if (err instanceof HttpError) {
    switch (err.kind) {
      case 'offline':
        return 'You’re offline. Connect to the internet to get the latest forecast.';
      case 'timeout':
        return 'The weather service is slow to respond. Please try again.';
      case 'rate-limit':
        return err.retryAfter
          ? `The free weather service is busy. Try again in about ${Math.ceil(err.retryAfter / 60)} min.`
          : 'The free weather service is busy right now. Please try again shortly.';
      case 'server':
        return 'The weather service is having trouble right now. Please try again shortly.';
      case 'client':
        return `The weather service rejected the request: ${err.message}`;
      case 'parse':
        return 'The weather service sent an unexpected response.';
      case 'aborted':
        return 'Request cancelled.';
    }
  }
  return 'Something went wrong while loading the weather.';
}
