import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typedRoutes: true,
  serverExternalPackages: ["@react-pdf/renderer", "exceljs"],
};

export default nextConfig;
