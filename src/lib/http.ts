import { Session, Timeout, CurlOpt, type Response } from 'impers';

/**
 * Browser fingerprint used for every outbound request to Darwinbox.
 * impers (curl-impersonate) mimics the TLS/JA3 + HTTP/2 fingerprint of this
 * browser and sends its default header set (User-Agent, sec-ch-ua, Accept...).
 * Do NOT override User-Agent per request: it must stay consistent with the
 * TLS fingerprint or Cloudflare may flag the mismatch.
 *
 * Override with IMPERS_IMPERSONATE (e.g. "chrome152" for a Windows profile).
 */
export const IMPERSONATE = process.env.IMPERS_IMPERSONATE || 'chrome';

export interface HttpErrorResponse {
  status: number;
  data: unknown;
}

/**
 * Error shape compatible with the previous axios usage: route handlers read
 * `error.response?.status` / `error.response?.data`, and the attendance worker
 * treats `code === 'ECONNABORTED'` as an ambiguous timeout.
 */
export class UpstreamHttpError extends Error {
  response?: HttpErrorResponse;
  code?: string;

  constructor(message: string, opts: { response?: HttpErrorResponse; code?: string; cause?: unknown } = {}) {
    super(message, { cause: opts.cause });
    this.name = 'UpstreamHttpError';
    this.response = opts.response;
    this.code = opts.code;
  }
}

/**
 * Network options from the environment, so connectivity problems on a server
 * can be fixed in its config without a code change (see /api/debug/network):
 * - IMPERS_DNS_SERVERS      comma list, e.g. "1.1.1.1,8.8.8.8" (curl's own resolver)
 * - IMPERS_HTTP_VERSION     "1.1" | "2" | "3"
 * - IMPERS_PROXY            e.g. "http://user:pass@host:3128" or "socks5://host:1080"
 * - IMPERS_CONNECT_TIMEOUT  seconds to wait for the TCP/TLS connection (default 10)
 * - IMPERS_IP_RESOLVE       "v4" to make curl use IPv4 only
 */
export function getNetworkOptions() {
  const dnsServers = (process.env.IMPERS_DNS_SERVERS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const httpVersion = process.env.IMPERS_HTTP_VERSION as '1.1' | '2' | '3' | undefined;
  const connectTimeout = Number(process.env.IMPERS_CONNECT_TIMEOUT) || 10;
  const ipv4Only = process.env.IMPERS_IP_RESOLVE === 'v4';
  return {
    ...(dnsServers.length > 0 ? { dnsServers } : {}),
    ...(httpVersion ? { httpVersion } : {}),
    ...(process.env.IMPERS_PROXY ? { proxy: process.env.IMPERS_PROXY } : {}),
    ...(ipv4Only ? { curlOptions: { [CurlOpt.IPRESOLVE]: 1 } } : {}),
    connectTimeout,
  };
}

/** Create an isolated session (own cookie jar) with the impersonation profile. */
export function createSession(timeoutSeconds = 30): Session {
  return new Session({ impersonate: IMPERSONATE, timeout: timeoutSeconds, ...getNetworkOptions() });
}

function parseBody(res: Response): unknown {
  try {
    return res.json();
  } catch {
    return res.text;
  }
}

/**
 * POST a JSON body and return the parsed JSON response.
 * Each call uses a fresh session so cookies never leak between users.
 * Throws UpstreamHttpError on non-2xx (like axios did) and on timeouts.
 */
export async function postJson<T = any>(url: string, body: unknown, timeoutMs = 30000): Promise<T> {
  const session = createSession(timeoutMs / 1000);
  try {
    const res = await session.post(url, { json: body });
    const data = parseBody(res);
    if (!res.ok) {
      throw new UpstreamHttpError(`Request failed with status code ${res.status}`, {
        response: { status: res.status, data },
      });
    }
    return data as T;
  } catch (err) {
    if (err instanceof UpstreamHttpError) throw err;
    if (err instanceof Timeout) {
      throw new UpstreamHttpError(`timeout of ${timeoutMs}ms exceeded`, { code: 'ECONNABORTED', cause: err });
    }
    throw err;
  } finally {
    await session.close();
  }
}
