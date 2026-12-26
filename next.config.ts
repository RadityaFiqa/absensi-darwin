import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // impers loads libcurl-impersonate through the koffi native FFI module;
  // keep them out of the server bundle so they are required natively.
  serverExternalPackages: ["impers", "koffi"],
  // Service worker must always be fetched fresh so updates reach installed PWAs.
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
