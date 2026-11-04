import { defineConfig } from "vite";
import dts from "vite-plugin-dts";
export default defineConfig({
  plugins: [dts({ insertTypesEntry: true, pathsToAliases: false, include: ["src"], entryRoot: "src", exclude: ["**/*.test.*", "**/__tests__/**"] })],
  build: {
    lib: { entry: { index: "src/index.ts", browser: "src/browser.tsx" }, formats: ["es", "cjs"], fileName: (format, name) => `${name}.${format === "es" ? "js" : "cjs"}` },
    rollupOptions: { external: [/^@aibyters\//, "html-to-image", "zod", "react", "react/jsx-runtime", "react-dom/client", "react-dom"] },
  },
});
