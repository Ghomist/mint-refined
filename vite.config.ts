import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: {
    port: 1430,
    strictPort: true,
    host: "127.0.0.1",
    watch: { ignored: ["**/core/**", "**/internal/**", "**/build/**"] }
  },
  build: { target: "es2022", outDir: "dist", emptyOutDir: true },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } }
});
