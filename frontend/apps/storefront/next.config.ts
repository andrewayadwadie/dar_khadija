import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { shopHeaders } from "./lib/security";

/** Where uploaded images are: R2, or the API of a developer's machine. Read when building. */
const imagesAddress = process.env.IMAGES_ADDRESS?.replace(/\/$/, "");

const images: NextConfig["images"] = imagesAddress
  ? {
      remotePatterns: [new URL(`${imagesAddress}/**`)],
      maximumRedirects: 0,
      // Next.js refuses private addresses, which protects servers. Only a developer's machine needs one.
      dangerouslyAllowLocalIP: new URL(imagesAddress).hostname === "localhost",
    }
  : undefined;

// Browser code (Load more, the quick-add sheet) calls /api on the storefront's own address, and
// this forwards it to the API of a developer's machine or of the browser tests. "next build" stores
// the value, so set it there too. In production the proxy in front does the same, and it stays empty.
const apiProxyTarget = process.env.API_PROXY_TARGET?.replace(/\/$/, "");

const config: NextConfig = {
  images,
  // For StoredImage and the reports of problems, which have to know what was set when building.
  env: { IMAGES_ADDRESS: imagesAddress ?? "", RELEASE: process.env.RELEASE ?? "" },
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
  experimental: {
    agentUpgrade: false,
    // Allows app/global-not-found.tsx. A root not-found.tsx that reads the language from the
    // request would stop every other page from being prebuilt.
    globalNotFound: true,
  },
  async headers() {
    return [{ source: "/:path*", headers: shopHeaders(imagesAddress) }];
  },
  async rewrites() {
    // Only the public API; proxy.ts leaves /api out of the language redirect.
    return apiProxyTarget
      ? [{ source: "/api/v1/:path*", destination: `${apiProxyTarget}/api/v1/:path*` }]
      : [];
  },
  transpilePackages: [
    "@dar-khadija/api-client",
    "@dar-khadija/i18n",
    "@dar-khadija/motion",
    "@dar-khadija/ui",
  ],
};

export default createNextIntlPlugin({
  requestConfig: "../../packages/i18n/src/request.ts",
  experimental: {
    // Reads the placeholders and plurals of the texts when building, so shoppers do not download the 9 KB that would do it
    // in their browser. t.raw() does not work with it.
    messages: {
      path: "../../packages/i18n/src/messages",
      format: "json",
      locales: "infer",
      precompile: true,
    },
  },
})(config);
