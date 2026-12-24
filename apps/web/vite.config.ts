import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  envDir: "../..",
  resolve: { tsconfigPaths: true, dedupe: ["react", "react-dom", "@base-ui/react"] },
  plugins: [react(), tailwindcss()],
});
