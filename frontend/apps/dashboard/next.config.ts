import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// The browser treats http://localhost:3001 and https://localhost:7001 as two sites, so the
// session cookie would not travel between them. On a developer's machine and in the browser tests
// the dashboard therefore calls /api on its own address, and this forwards it. "next build" stores
// the value, so set it there too. In production both are subdomains of one site, and it stays empty.
const apiProxyTarget = process.env.API_PROXY_TARGET;

const config: NextConfig = {
  poweredByHeader: false,
  // Our rules are in CLAUDE.md; without these two, "next dev" adds its own AGENTS.md.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Allows app/global-not-found.tsx. A root not-found.tsx that reads the language from the
    // request would stop every other page from being prebuilt.
    globalNotFound: true,
  },
  async rewrites() {
    return apiProxyTarget
      ? [{ source: "/api/:path*", destination: `${apiProxyTarget}/api/:path*` }]
      : [];
  },
  transpilePackages: [
    "@dar-khadija/api-client",
    "@dar-khadija/i18n",
    "@dar-khadija/motion",
    "@dar-khadija/ui",
  ],
};

export default createNextIntlPlugin("../../packages/i18n/src/request.ts")(config);
