/**
 * What both websites tell the browser about their pages (016 FR-008). HSTS comes from the proxy in front, which is what
 * speaks HTTPS.
 */
export const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

export const POLICY_HEADER = "Content-Security-Policy";

interface Allowed {
  scripts: string[];
  frames?: string[];
  /** Where uploaded pictures are, when that is another address. */
  imagesAddress?: string;
}

/** From where a page may load what it shows and runs. A page that needs a new source needs a new word here. */
export function contentPolicy({ scripts, frames = ["'none'"], imagesAddress }: Allowed) {
  const isDevelopment = process.env.NODE_ENV === "development";
  const directives = {
    "default-src": ["'self'"],
    // React rebuilds the errors of the server with eval, only in development.
    "script-src": [...scripts, ...(isDevelopment ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": [
      "'self'",
      "data:",
      "blob:",
      ...(imagesAddress ? [new URL(imagesAddress).origin] : []),
    ],
    // The Owner enters the address of a video, which can be anywhere.
    "media-src": ["'self'", "https:"],
    "connect-src": ["'self'"],
    "frame-src": frames,
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, sources]) => [name, ...sources].join(" "))
    .join("; ");
}
