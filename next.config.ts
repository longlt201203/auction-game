import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // The dev server listens on 0.0.0.0 (server.ts). Let devices on the local network load dev assets
  // (Next blocks origins other than localhost by default, so the page never hydrates and the socket never
  // connects). `*` matches one label, so these cover private IPv4, plus the address ranges of the
  // Radmin VPN (26.x) and Hamachi (25.x) virtual LANs. For any other host, list it in DEV_ORIGINS (comma-separated).
  allowedDevOrigins: [
    "192.168.*.*",
    "10.*.*.*",
    "172.*.*.*",
    "26.*.*.*",
    "25.*.*.*",
    "*.local",
    ...(process.env.DEV_ORIGINS?.split(",")
      .map((s) => s.trim())
      .filter(Boolean) ?? []),
  ],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
