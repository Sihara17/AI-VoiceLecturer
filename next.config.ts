import type { NextConfig } from "next";
const nextConfig: NextConfig = { serverExternalPackages: ["jszip", "better-sqlite3", "pdfjs-dist"] };
export default nextConfig;
