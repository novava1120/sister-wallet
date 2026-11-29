import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  // GitHub Pages serves the site at https://<account>.github.io/sister-wallet/
  // (dev server stays at http://localhost:5174/ so the launcher URL does not change)
  base: command === "build" ? "/sister-wallet/" : "/",
  server: {
    // This computer only
    host: "localhost",
    // Different from nova前線基地 (5173); local-mode data is tied to this address
    port: 5174,
    strictPort: true,
  },
}));
