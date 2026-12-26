import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // impers loads libcurl-impersonate through the koffi native FFI module;
  // keep them out of the server bundle so they are required natively.
  serverExternalPackages: ["impers", "koffi"],
};

export default nextConfig;
