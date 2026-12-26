// Download libcurl-impersonate at BUILD time and keep it inside the app folder,
// so the deployed app never depends on GitHub at runtime and never silently
// falls back to the system libcurl (which has no browser impersonation and
// gets blocked by Cloudflare).
//
// Used by nixpacks.toml. IMPER_CACHE_DIR must point to the same folder at
// build and run time (nixpacks.toml sets it to /app/.impers).
import { join } from 'node:path';

process.env.IMPER_CACHE_DIR ||= join(process.cwd(), '.impers');

const { resolveLibrary } = await import('impers');
const lib = await resolveLibrary();

console.log(`[impers] cache dir: ${process.env.IMPER_CACHE_DIR}`);
console.log(`[impers] library:   ${lib.path}`);
console.log(`[impers] impersonate support: ${lib.isImpersonate}`);

if (!lib.isImpersonate || !lib.path) {
  console.error('[impers] libcurl-impersonate could not be downloaded; refusing to build with plain libcurl.');
  process.exit(1);
}
