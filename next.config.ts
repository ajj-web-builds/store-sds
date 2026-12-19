import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Bundled sample catalog and PDFs are read from disk at runtime (ADR-0004).
  outputFileTracingIncludes: { "/**": ["./data/samples/**"] },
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
