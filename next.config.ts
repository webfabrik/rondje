import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // De help leest docs/help/*.md (zie src/lib/help-docs.ts).
  outputFileTracingIncludes: {
    "/help": ["./docs/help/**/*"],
    "/help/*": ["./docs/help/**/*"],
  },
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
