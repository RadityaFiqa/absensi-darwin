import dns from 'node:dns/promises';
import net from 'node:net';
import { Session, Curl, Timeout, CurlOpt, type Response } from 'impers';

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
 * - IMPERS_PIN_DNS          "0" to let curl do its own DNS lookups (default: Node resolves, see below)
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
    connectTimeout,
    ipv4Only,
  };
}

/*
 * DNS pinning.
 * In the Nixpacks container the prebuilt libcurl-impersonate never finishes
 * its own name lookup (namelookup_time stays 0 until the timeout), while
 * Node resolves the same host in ~10ms. So Node resolves every request's host
 * and hands the addresses to curl with CURLOPT_RESOLVE ("host:port:ip,..."),
 * and curl skips its resolver. IPv4 first: many servers have no IPv6 route.
 * Covers every request host; this app follows redirects by hand
 * (allowRedirects: false), so curl never resolves a host on its own.
 */
const PIN_DNS = process.env.IMPERS_PIN_DNS !== '0';
const DNS_CACHE_MS = 60_000;
const dnsCache = new Map<string, { addrs: string; expires: number }>();

/** "ip1,[ip6]" for CURLOPT_RESOLVE, or null when the host needs no lookup. */
export async function resolveForCurl(hostname: string, ipv4Only = getNetworkOptions().ipv4Only): Promise<string | null> {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (!host || net.isIP(host) || host === 'localhost') return null;
  const key = `${host}|${ipv4Only ? 4 : 0}`;
  const cached = dnsCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.addrs;

  const all = await dns.lookup(host, { all: true });
  const v4 = all.filter((a) => a.family === 4).map((a) => a.address);
  const v6 = ipv4Only ? [] : all.filter((a) => a.family === 6).map((a) => `[${a.address}]`);
  const list = [...v4, ...v6];
  if (list.length === 0) return null;
  const addrs = list.join(',');
  dnsCache.set(key, { addrs, expires: Date.now() + DNS_CACHE_MS });
  return addrs;
}

async function curlOptionsFor(url: string): Promise<Record<number, unknown>> {
  const opts: Record<number, unknown> = {};
  const { ipv4Only } = getNetworkOptions();
  if (ipv4Only) opts[CurlOpt.IPRESOLVE] = 1;
  if (!PIN_DNS) return opts;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return opts;
  }
  const port = u.port || (u.protocol === 'http:' ? '80' : '443');
  const addrs = await resolveForCurl(u.hostname, ipv4Only);
  if (addrs) opts[CurlOpt.RESOLVE] = [`${u.hostname}:${port}:${addrs}`];
  return opts;
}

/**
 * Patch impers once (idempotent across HMR reloads):
 * - Curl#setOpt accepts string arrays as curl string lists (impers only does
 *   that internally for headers), which CURLOPT_RESOLVE needs.
 * - Session#request adds the per-request curl options above, merged with the
 *   session's and the request's own curlOptions (impers merges shallowly).
 */
const PATCHED = Symbol.for('absensi.impers.dnsPinning');
function installImpersPatch() {
  const curlProto = Curl.prototype as any;
  if (curlProto[PATCHED]) return;
  curlProto[PATCHED] = true;

  const origSetOpt = curlProto.setOpt;
  curlProto.setOpt = function (option: number, value: unknown) {
    if (Array.isArray(value)) return this.setStringList(option, value);
    return origSetOpt.call(this, option, value);
  };

  const sessionProto = Session.prototype as any;
  const origRequest = sessionProto.request;
  sessionProto.request = async function (method: string, url: string, options: any = {}) {
    const extra = await curlOptionsFor(url);
    if (Object.keys(extra).length === 0) return origRequest.call(this, method, url, options);
    return origRequest.call(this, method, url, {
      ...options,
      curlOptions: { ...extra, ...(this._defaults?.curlOptions || {}), ...(options.curlOptions || {}) },
    });
  };
}
installImpersPatch();

/** Create an isolated session (own cookie jar) with the impersonation profile. */
export function createSession(timeoutSeconds = 30): Session {
  const { ipv4Only: _ipv4Only, ...network } = getNetworkOptions();
  return new Session({ impersonate: IMPERSONATE, timeout: timeoutSeconds, ...network });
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
