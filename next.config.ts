import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  env: {
    // Shown in Pengaturan so support can tell which build a phone runs.
    NEXT_PUBLIC_APP_VERSION: process.env.npm_package_version ?? "dev",
  },
  experimental: {
    // forbidden() / unauthorized() render 403/401 pages (src/app/forbidden.tsx)
    authInterrupts: true,
  },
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
