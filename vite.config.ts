import netlify from "@netlify/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), netlify({ edgeFunctions: { enabled: false } } as never)],
  test: {
    include: ["src/**/*.test.ts", "netlify/**/*.test.ts"],
  },
} as never);
