import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",

  /*
    Served at https://orbitalz.com/sdd, behind Caddy, beside the trust centre
    and the house-brand shell. Paths rather than a subdomain so the search
    authority of one domain compounds instead of being split three ways.

    This is not Next.js multi-zones: that is Next-to-Next, and the trust
    centre is FastAPI. Caddy is the router, so this app has to know its own
    prefix or every asset under /_next and every internal link would resolve
    at the domain root and 404 against the static shell.

    Hardcoded rather than read from the environment because basePath is
    baked in at build time: making it a variable would let dev and production
    differ in exactly the way that hides subpath bugs until they are live.
    `npm run dev` therefore serves http://localhost:3100/sdd too, which is
    the point.
  */
  basePath: "/sdd",
  serverExternalPackages: ["exceljs", "mammoth", "unpdf", "docx", "postgres"],
  experimental: { serverActions: { bodySizeLimit: "25mb" } },

  /*
    Deliberately no Content-Security-Policy: the pages carry inline styles
    throughout, so a policy strict enough to be worth having would need
    'unsafe-inline' and would not be. The headers below are the ones that cost
    nothing and stop the cheap attacks.
  */
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
      ],
    }];
  },
};

export default nextConfig;
