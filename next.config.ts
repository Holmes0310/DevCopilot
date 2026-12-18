import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Produce the minimal Node.js server used by the Tencent Cloud Docker image.
  // Runtime secrets remain server-side and are injected by docker compose.
  output: "standalone",
};

export default nextConfig;
