import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typedRoutes: true,
  serverExternalPackages: ["@react-pdf/renderer", "exceljs"],
  allowedDevOrigins: ['192.168.1.39:3000',"localhost:3000"],
};

export default nextConfig;
