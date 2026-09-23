import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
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
