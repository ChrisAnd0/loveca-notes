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
  // The admin pages read the name dictionaries and the AI drafts at runtime
  // (src/lib/dictionaries.ts, src/lib/drafts.ts). Next only ships files it sees
  // imported, so list them for those routes.
  outputFileTracingIncludes: {
    "/admin": ["./data/dictionaries/*.csv", "./data/drafts/*.json"],
    "/admin/**": ["./data/dictionaries/*.csv", "./data/drafts/*.json"],
  },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
