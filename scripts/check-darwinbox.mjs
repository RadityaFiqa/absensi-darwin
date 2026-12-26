#!/usr/bin/env node
// Quick check: can this machine reach Darwinbox through impers?
//
// Setup (Node 18+), in an empty folder:
//   npm init -y && npm i impers@0.1.6
//   node check-darwinbox.mjs                  # chrome123 + chrome154
//   node check-darwinbox.mjs chrome120 plain  # other profiles ("plain" = no impersonation)
//
// The first run downloads libcurl-impersonate (~10 MB) from GitHub.
import { Session, Curl, CurlOpt, CurlInfo, resolveLibrary } from 'impers';

const URL_LOGIN = 'https://insantangguh-bulog.darwinbox.com/user/login';
const profiles = process.argv.slice(2).length ? process.argv.slice(2) : ['chrome123', 'chrome154'];
const HTTP_NAMES = { 2: '1.1', 3: '2', 30: '3' };

const lib = await resolveLibrary();
console.log(`libcurl : ${lib.path} (impersonate: ${lib.isImpersonate})`);
console.log(`version : ${Curl.version()}`);
console.log(`target  : ${URL_LOGIN}\n`);

// 1) Blocking request per profile, fresh connection, with step timings
for (const profile of profiles) {
  const c = new Curl();
  let bytes = 0;
  let error = null;
  try {
    if (profile !== 'plain') c.impersonate(profile, true);
    c.setOpt(CurlOpt.URL, URL_LOGIN);
    c.setOpt(CurlOpt.CONNECTTIMEOUT, 20);
    c.setOpt(CurlOpt.TIMEOUT, 30);
    c.setOpt(CurlOpt.NOSIGNAL, 1);
    c.setOpt(CurlOpt.FRESH_CONNECT, 1);
    c.setWriteFunction((chunk) => { bytes += chunk.length; });
    c.perform();
  } catch (err) {
    error = err.message;
  }
  const t = (info) => `${(Number(c.getInfo(info)) * 1000).toFixed(0)}ms`;
  console.log(
    `${profile.padEnd(10)} ${error ? `ERROR ${error}` : `HTTP ${c.getInfo(CurlInfo.RESPONSE_CODE)}`}` +
    ` | http/${HTTP_NAMES[c.getInfo(CurlInfo.HTTP_VERSION)] ?? '-'} ip ${c.getInfo(CurlInfo.PRIMARY_IP) || '-'}` +
    ` | dns ${t(CurlInfo.NAMELOOKUP_TIME)} tcp ${t(CurlInfo.CONNECT_TIME)} tls ${t(CurlInfo.APPCONNECT_TIME)}` +
    ` total ${t(CurlInfo.TOTAL_TIME)} | ${bytes} bytes`
  );
  c.cleanup();
}

// 2) Same request the way the app does it (async Session)
const profile = profiles.find((p) => p !== 'plain') || 'chrome';
const session = new Session({ impersonate: profile, timeout: 30 });
const t0 = Date.now();
try {
  const res = await session.get(URL_LOGIN, { allowRedirects: false });
  console.log(`\nSession ${profile}: HTTP ${res.status} over HTTP/${res.httpVersionString} in ${Date.now() - t0}ms, ${res.content.length} bytes`);
} catch (err) {
  console.log(`\nSession ${profile}: ERROR after ${Date.now() - t0}ms: ${err.message}`);
} finally {
  await session.close();
}
console.log('\nHTTP 200 = works. HTTP 403 from "plain" is expected (no browser fingerprint).');
