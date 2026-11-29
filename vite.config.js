import { defineConfig } from "vite";

export default defineConfig({
  // GitHub Pages deploy will change this to '/<repo name>/'
  base: "/",
  server: {
    // This computer only
    host: "localhost",
    // Different from nova前線基地 (5173); local-mode data is tied to this address
    port: 5174,
    strictPort: true,
  },
});
