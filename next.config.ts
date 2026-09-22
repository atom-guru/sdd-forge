import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["exceljs", "mammoth", "unpdf", "docx", "postgres"],
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
};

export default nextConfig;
