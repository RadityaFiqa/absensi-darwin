import { NextResponse, type NextRequest } from 'next/server';
import { Curl, CurlOpt, CurlInfo } from 'impers';
import { IMPERSONATE, resolveForCurl } from '@/lib/http';

/**
 * GET /api/debug/tls?case=<profile>
 * One isolated TLS handshake timing from THIS server to Darwinbox: a fresh
 * connection (no reuse), DNS pinned from Node, long timeouts, so a slow
 * handshake shows its real duration instead of hitting the 10s app limit.
 *
 * case: "plain" (curl without browser impersonation), or an impersonation
 * target such as "chrome120", "chrome123", "chrome154". Default: the
 * configured IMPERS_IMPERSONATE profile. Only that fixed list is accepted and
 * the target URL is fixed.
 *
 * Blocking curl_easy_perform: the server is busy for up to ~30s per call.
 */

export const dynamic = 'force-dynamic';

const HOST = 'insantangguh-bulog.darwinbox.com';
const URL_LOGIN = `https://${HOST}/user/login`;
const ALLOWED_CASES = ['plain', 'chrome120', 'chrome123', 'chrome124', 'chrome131', 'chrome154', 'firefox133', 'safari180'];

function configuredTarget(): string {
  return IMPERSONATE === 'chrome' ? 'chrome154' : IMPERSONATE;
}

export async function GET(request: NextRequest) {
  const requested = request.nextUrl.searchParams.get('case') || configuredTarget();
  if (!ALLOWED_CASES.includes(requested) && requested !== configuredTarget()) {
    return NextResponse.json({ error: `case must be one of: ${ALLOWED_CASES.join(', ')}` }, { status: 400 });
  }
  const http11 = request.nextUrl.searchParams.get('http') === '1.1';

  const pinned = await resolveForCurl(HOST, true).catch(() => null);

  const curl = new Curl() as any;
  const startedAt = new Date().toISOString();
  const info = () => ({
    status: Number(curl.getInfo(CurlInfo.RESPONSE_CODE)) || null,
    http_version: curl.getInfo(CurlInfo.HTTP_VERSION),
    ip: curl.getInfo(CurlInfo.PRIMARY_IP) || null,
    dns_s: curl.getInfo(CurlInfo.NAMELOOKUP_TIME),
    tcp_s: curl.getInfo(CurlInfo.CONNECT_TIME),
    tls_s: curl.getInfo(CurlInfo.APPCONNECT_TIME),
    first_byte_s: curl.getInfo(CurlInfo.STARTTRANSFER_TIME),
    total_s: curl.getInfo(CurlInfo.TOTAL_TIME),
    os_errno: curl.getInfo(CurlInfo.OS_ERRNO),
  });

  try {
    if (requested !== 'plain') curl.impersonate(requested, true);
    curl.setOpt(CurlOpt.URL, URL_LOGIN);
    curl.setOpt(CurlOpt.CONNECTTIMEOUT, 25);
    curl.setOpt(CurlOpt.TIMEOUT, 30);
    curl.setOpt(CurlOpt.NOSIGNAL, 1);
    curl.setOpt(CurlOpt.FRESH_CONNECT, 1);
    curl.setOpt(CurlOpt.FORBID_REUSE, 1);
    curl.setOpt(CurlOpt.IPRESOLVE, 1); // IPv4 only: this server has no IPv6 route
    if (http11) curl.setOpt(CurlOpt.HTTP_VERSION, 2); // CURL_HTTP_VERSION_1_1
    if (pinned) curl.setStringList(CurlOpt.RESOLVE, [`${HOST}:443:${pinned}`]);
    let bytes = 0;
    curl.setWriteFunction((chunk: Buffer) => {
      bytes += chunk.length;
    });

    let error: string | null = null;
    try {
      curl.perform();
    } catch (err: any) {
      error = String(err?.message || err);
    }
    return NextResponse.json({
      started_at: startedAt,
      case: requested,
      forced_http11: http11,
      pinned,
      ok: !error,
      error,
      bytes,
      ...info(),
    });
  } finally {
    curl.cleanup();
  }
}
