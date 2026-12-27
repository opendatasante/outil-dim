import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingIncludes: {
    "/api/**/*": ["./data/generated/**/*"],
  },
  webpack: (config, { dev }) => {
    if (dev) {
      config.watchOptions = {
        ...config.watchOptions,
        ignored: [
          "**/.next/**",
          "**/node_modules/**",
          "**/data/**",
          "**/.aistudio/**",
          "**/.playwright-cli/**",
          "**/.git/**",
          "**/dist/**",
          "**/tsconfig.tsbuildinfo",
        ],
      };
    }
    return config;
  },
};

export default nextConfig;
