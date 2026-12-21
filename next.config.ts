import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The admin pages read the name dictionaries at runtime (src/lib/dictionaries.ts).
  // Next only ships files it sees imported, so list them for those routes.
  outputFileTracingIncludes: {
    "/admin": ["./data/dictionaries/*.csv"],
    "/admin/**": ["./data/dictionaries/*.csv"],
  },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
