import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// AC-12 / AC-22: self plus the Google sign-in origin only. The GIS script is added on demand on /editor.
// Next.js needs inline bootstrap scripts and Tailwind/React inline styles.
const GOOGLE = "https://accounts.google.com";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${GOOGLE}${isDev ? " 'unsafe-eval'" : ""}`,
  `style-src 'self' 'unsafe-inline' ${GOOGLE}`,
  `img-src 'self' data: ${GOOGLE}`,
  "font-src 'self'",
  `connect-src 'self' ${GOOGLE}${isDev ? " ws:" : ""}`,
  `frame-src 'self' blob: ${GOOGLE}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
  // Bundled sample catalog and PDFs are read from disk at runtime (ADR-0004).
  outputFileTracingIncludes: {
    "/**": ["./data/samples/**"],
    "/api/editor/upload": ["./node_modules/pdfjs-dist/legacy/build/**"],
    "/api/editor/import-url": ["./node_modules/pdfjs-dist/legacy/build/**"],
    "/api/public/add": ["./node_modules/pdfjs-dist/legacy/build/**"],
  },
  // pdfjs-dist is loaded from node_modules at runtime for server-side text extraction (ADR-0010).
  serverExternalPackages: ["pdfjs-dist"],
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
