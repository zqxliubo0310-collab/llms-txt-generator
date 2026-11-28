import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The dev server is bound to 0.0.0.0. Browsers that open it as 127.0.0.1,
  // or through the hosted preview hostname, are otherwise blocked from JS and HMR.
  allowedDevOrigins: ["127.0.0.1", "*.agent.cvm.dev"],
  serverExternalPackages: ["cheerio", "undici"],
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
