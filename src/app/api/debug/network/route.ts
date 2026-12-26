import { NextResponse } from 'next/server';
import dns from 'node:dns/promises';
import net from 'node:net';
import { Session, Curl, CurlOpt, CurlInfo, resolveLibrary } from 'impers';
import { IMPERSONATE, getNetworkOptions, resolveForCurl } from '@/lib/http';

/**
 * GET /api/debug/network
 * Connectivity check from THIS server to Darwinbox, to diagnose timeouts in
 * the SSO login. No login required (login is what breaks), and the target is
 * fixed: no URL is taken from the request.
 *
 * Compares: Node DNS, raw TCP to 443 over IPv4/IPv6, Node's own fetch, and
 * impers (curl-impersonate) with the current config plus variants
 * (HTTP/1.1, public DNS servers) to tell which setting fixes it.
 */

export const dynamic = 'force-dynamic';

const HOST = 'insantangguh-bulog.darwinbox.com';
const URL_LOGIN = `https://${HOST}/user/login`;

async function timed<T>(fn: () => Promise<T>): Promise<{ ok: boolean; ms: number; result?: T; error?: string }> {
  const t0 = Date.now();
  try {
    const result = await fn();
    return { ok: true, ms: Date.now() - t0, result };
  } catch (err: any) {
    const cause = err?.cause?.code || err?.cause?.message || err?.code;
    return { ok: false, ms: Date.now() - t0, error: `${err?.name || 'Error'}: ${err?.message}${cause ? ` (${cause})` : ''}` };
  }
}

function tcpConnect(address: string, family: 4 | 6, timeoutMs = 5000): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host: address, port: 443, family });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error(`TCP connect to ${address}:443 timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    socket.once('connect', () => {
      clearTimeout(timer);
      socket.end();
      resolve(`connected to ${address}:443`);
    });
    socket.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function impersGet(extra: Record<string, unknown>) {
  const session = new Session({ impersonate: IMPERSONATE, timeout: 12, connectTimeout: 8, ...extra });
  try {
    const res = await session.get(URL_LOGIN, { allowRedirects: false });
    return {
      status: res.status,
      http: res.httpVersionString,
      ip: res.primaryIp,
      bytes: res.content.length,
      cloudflare: res.headers.get('server') || null,
      cf_mitigated: res.headers.get('cf-mitigated') || null,
    };
  } finally {
    await session.close();
  }
}

/**
 * Same request with a plain blocking curl_easy_perform: bypasses impers'
 * multi/socket polling loop. If this works while the Session variants time
 * out, the bug is in that loop on this platform, not in the network.
 * Blocks the event loop for at most ~10s (debug endpoint only).
 */
function impersSync(ipv4: boolean, pinned: string | null = null) {
  const curl = new Curl();
  const info = () => ({
    status: Number(curl.getInfo(CurlInfo.RESPONSE_CODE)) || null,
    ip: curl.getInfo(CurlInfo.PRIMARY_IP) || null,
    dns_s: curl.getInfo(CurlInfo.NAMELOOKUP_TIME),
    tcp_s: curl.getInfo(CurlInfo.CONNECT_TIME),
    tls_s: curl.getInfo(CurlInfo.APPCONNECT_TIME),
    total_s: curl.getInfo(CurlInfo.TOTAL_TIME),
    os_errno: curl.getInfo(CurlInfo.OS_ERRNO),
  });
  try {
    curl.impersonate(IMPERSONATE === 'chrome' ? 'chrome154' : IMPERSONATE, true);
    curl.setOpt(CurlOpt.URL, URL_LOGIN);
    curl.setOpt(CurlOpt.CONNECTTIMEOUT, 8);
    curl.setOpt(CurlOpt.TIMEOUT, 10);
    curl.setOpt(CurlOpt.NOSIGNAL, 1);
    if (ipv4) curl.setOpt(CurlOpt.IPRESOLVE, 1);
    // string array -> curl slist (patched setOpt in lib/http)
    if (pinned) curl.setOpt(CurlOpt.RESOLVE, [`${HOST}:443:${pinned}`] as unknown as string);
    let bytes = 0;
    curl.setWriteFunction((chunk: Buffer) => {
      bytes += chunk.length;
    });
    try {
      curl.perform();
    } catch (err: any) {
      return { ok: false, error: String(err?.message || err), ...info() };
    }
    return { ok: true, bytes, ...info() };
  } finally {
    curl.cleanup();
  }
}

/** One Session request with impers' internal [curl-multi] debug log captured. */
async function impersWithMultiLog(extra: Record<string, unknown>) {
  const lines: string[] = [];
  const origLog = console.log;
  const prevFlag = process.env.IMPERS_DEBUG_TESTS;
  console.log = (...args: unknown[]) => {
    const line = args.map(String).join(' ');
    if (line.startsWith('[curl-multi]')) {
      if (lines.length < 60) lines.push(line);
      return;
    }
    origLog(...args);
  };
  process.env.IMPERS_DEBUG_TESTS = '1';
  try {
    const r = await timed(() => impersGet(extra));
    return { ...r, multi_log: lines };
  } finally {
    console.log = origLog;
    if (prevFlag === undefined) delete process.env.IMPERS_DEBUG_TESTS;
    else process.env.IMPERS_DEBUG_TESTS = prevFlag;
  }
}

export async function GET() {
  const startedAt = new Date().toISOString();
  const library = await timed(() => resolveLibrary());

  const lookup = await timed(() => dns.lookup(HOST, { all: true }));
  const addrs = (lookup.result || []) as Array<{ address: string; family: number }>;
  const v4 = addrs.find((a) => a.family === 4)?.address;
  const v6 = addrs.find((a) => a.family === 6)?.address;

  const { ipv4Only, ...configured } = getNetworkOptions();
  const pinned = await timed(() => resolveForCurl(HOST, ipv4Only));

  const [tcp4, tcp6, nodeFetch, impersConfigured, impersHttp11, impersPublicDns] = await Promise.all([
    v4 ? timed(() => tcpConnect(v4, 4)) : Promise.resolve({ ok: false, ms: 0, error: 'no IPv4 address from DNS' }),
    v6 ? timed(() => tcpConnect(v6, 6)) : Promise.resolve({ ok: false, ms: 0, error: 'no IPv6 address from DNS' }),
    timed(async () => {
      const res = await fetch(URL_LOGIN, { redirect: 'manual', signal: AbortSignal.timeout(12000) });
      return { status: res.status, server: res.headers.get('server') };
    }),
    timed(() => impersGet(configured)),
    timed(() => impersGet({ ...configured, httpVersion: '1.1' })),
    timed(() => impersGet({ ...configured, dnsServers: ['1.1.1.1', '8.8.8.8'] })),
  ]);

  // Sequential: these block the event loop or patch console.log
  const impersIpv4 = await timed(() => impersGet({ ...configured, curlOptions: { [CurlOpt.IPRESOLVE]: 1 } }));
  const impersMultiLog = await impersWithMultiLog(configured);
  const syncDefault = impersSync(false);
  const syncIpv4 = syncDefault.ok ? null : impersSync(true);
  const syncPinned = pinned.result ? impersSync(ipv4Only, pinned.result) : null;

  // Public egress IP of this server (to check whether Darwinbox/Cloudflare blocks it)
  const egress = await timed(async () => {
    const res = await fetch('https://api.ipify.org?format=json', { signal: AbortSignal.timeout(5000) });
    return (await res.json()) as { ip: string };
  });

  // "works" = Darwinbox answered with a non-error status (Cloudflare answers 403 to bots)
  const passed = (r: { ok: boolean; result?: unknown }) => r.ok && Number((r.result as any)?.status) < 400;
  const statusOf = (r: { result?: unknown }) => (r.result as any)?.status;

  const hints: string[] = [];
  const lib = library.result as { path: string | null; isImpersonate: boolean } | undefined;
  if (!lib?.isImpersonate) {
    hints.push('impers is NOT using libcurl-impersonate (fell back to plain libcurl, no browser fingerprint): check the build log for scripts/prefetch-libcurl.mjs and IMPER_CACHE_DIR.');
  }
  if (!lookup.ok) hints.push('DNS lookup failed in Node: the container has no working DNS.');
  if (v4 && !tcp4.ok) hints.push('TCP over IPv4 to port 443 fails: outbound HTTPS is blocked by the server firewall/provider, or the IP is blocked.');
  if (v6 && !tcp6.ok && tcp4.ok) hints.push('IPv6 is unreachable while IPv4 works (normal on many servers; curl falls back to IPv4).');
  if (!passed(impersConfigured)) {
    if (passed(impersPublicDns)) hints.push('impers works with public DNS: set IMPERS_DNS_SERVERS=1.1.1.1,8.8.8.8');
    if (passed(impersHttp11)) hints.push('impers works over HTTP/1.1: set IMPERS_HTTP_VERSION=1.1');
    if (statusOf(impersConfigured) === 403) hints.push('Cloudflare answers 403 to impers from this server: its IP is likely flagged; route through IMPERS_PROXY.');
    if (!impersConfigured.ok && tcp4.ok) hints.push('TCP works but the impers request times out: TLS/HTTP is being blocked or throttled for this server; try IMPERS_PROXY.');
    if (!tcp4.ok && !nodeFetch.ok && !impersConfigured.ok) hints.push('Nothing reaches Darwinbox from this server: allow outbound HTTPS or route through IMPERS_PROXY.');
  } else {
    hints.push('impers reaches Darwinbox with the current config (HTTP ' + statusOf(impersConfigured) + ').');
  }
  if (!passed(impersConfigured) && passed(impersIpv4)) hints.push('impers works when forced to IPv4: set IMPERS_IP_RESOLVE=v4');
  if (!passed(impersConfigured) && syncDefault.ok) hints.push("Blocking curl_easy_perform works but impers Session does not: impers' socket polling loop is broken on this platform (see impers_multi_log); the app needs a blocking-request fallback.");
  if (!syncDefault.ok && syncIpv4?.ok) hints.push('Blocking curl works only with IPv4.');
  if (!syncDefault.ok && syncPinned?.ok) hints.push("curl works once Node resolves the host (DNS pinning): curl's own resolver is what hangs. Pinning is on unless IMPERS_PIN_DNS=0.");
  if (!syncDefault.ok && !syncIpv4?.ok && tcp4.ok) hints.push('Even blocking curl fails while Node connects: a problem inside libcurl-impersonate on this system (see sync timings: dns_s/tcp_s/tls_s/os_errno).');
  if (statusOf(nodeFetch) === 403) hints.push('Plain Node fetch gets 403 from Cloudflare: expected, this is why impers is used.');

  return NextResponse.json({
    started_at: startedAt,
    target: URL_LOGIN,
    impersonate: IMPERSONATE,
    libcurl: { ...library, cache_dir: process.env.IMPER_CACHE_DIR || '(default user cache)' },
    configured_network_options: { ...configured, ipv4Only, proxy: configured.proxy ? '(set)' : undefined },
    dns_pinning: { enabled: process.env.IMPERS_PIN_DNS !== '0', resolved: pinned },
    dns_lookup: lookup,
    tcp_ipv4: tcp4,
    tcp_ipv6: tcp6,
    node_fetch: nodeFetch,
    impers_configured: impersConfigured,
    impers_http11: impersHttp11,
    impers_public_dns: impersPublicDns,
    impers_ipv4: impersIpv4,
    impers_multi_log: impersMultiLog,
    curl_sync: syncDefault,
    curl_sync_ipv4: syncIpv4,
    curl_sync_pinned: syncPinned,
    server_public_ip: egress,
    hints,
  });
}
