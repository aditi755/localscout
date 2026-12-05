import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  // Street map files go through our own domain: browsers can stall on HTTP/3 to OpenFreeMap (blank map).
  // Used by transformRequest in app/explore/explorer.tsx.
  rewrites: async () => [{ source: "/map/:path*", destination: "https://tiles.openfreemap.org/:path*" }],
  cacheComponents: true,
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
