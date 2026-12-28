import path from "node:path";
import { securityHeaders } from "@dar-khadija/config/security";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// The browser treats http://localhost:3001 and https://localhost:7001 as two sites, so the
// session cookie would not travel between them. On a developer's machine and in the browser tests
// the dashboard therefore calls /api on its own address, and this forwards it. "next build" stores
// the value, so set it there too. In production the proxy in front does the same, and it stays empty.
const apiProxyTarget = process.env.API_PROXY_TARGET;

const config: NextConfig = {
  // The commit, for the reports of problems. "next build" writes it into the scripts.
  env: { RELEASE: process.env.RELEASE ?? "" },
  // Only for the images of the live server (frontend/Dockerfile): a small server with just the files it needs. The packages
  // of the workspace lie two folders above this one.
  output: process.env.STANDALONE === "true" ? "standalone" : undefined,
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  // The commit. A page that was opened before a release then loads afresh at the next step, instead of mixing the two.
  deploymentId: process.env.RELEASE || undefined,
  // With a deploymentId every build would have the same id, and the files of two releases the same address. Caddy keeps
  // those of the last two weeks side by side.
  generateBuildId: () => process.env.RELEASE || null,
  poweredByHeader: false,
  // Our rules are in CLAUDE.md; without these two, "next dev" adds its own AGENTS.md.
  agentRules: false,
  // Pages are drawn for each request (proxy.ts), and Next.js then sends the title after the page. A search or a filter
  // asks for the same page again, which left it without a title for 0.3 seconds. With this the title comes along with
  // the page. The name of the setting is about bots that need the same; it is the documented way to switch this off.
  htmlLimitedBots: /.*/,
  experimental: {
    agentUpgrade: false,
    // Allows app/global-not-found.tsx. A root not-found.tsx that reads the language from the
    // request would stop every other page from being prebuilt.
    globalNotFound: true,
  },
  async headers() {
    // The content security policy differs from page to page, so proxy.ts adds it.
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return apiProxyTarget
      ? [{ source: "/api/:path*", destination: `${apiProxyTarget}/api/:path*` }]
      : [];
  },
  transpilePackages: [
    "@dar-khadija/api-client",
    "@dar-khadija/config",
    "@dar-khadija/i18n",
    "@dar-khadija/motion",
    "@dar-khadija/ui",
  ],
};

export default createNextIntlPlugin("../../packages/i18n/src/request.ts")(config);
