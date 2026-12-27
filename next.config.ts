import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import type { NextConfig } from "next";

export default function createNextConfig(phase: string): NextConfig {
  const isDevServer = phase === PHASE_DEVELOPMENT_SERVER;

  return {
    distDir: isDevServer ? ".next-dev" : ".next",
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
            "**/.next-dev/**",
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
}
