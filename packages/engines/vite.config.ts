import { defineConfig } from "vitest/config";
import dts from "vite-plugin-dts";
import path from "node:path";

export default defineConfig({
  plugins: [dts({ insertTypesEntry: true, pathsToAliases: false, include: ["src"], entryRoot: "src", exclude: ["**/*.test.*", "**/__tests__/**"] })],
  build: {
    lib: {
      entry: Object.fromEntries(["index", "echarts", "deck", "d3", "elk", "capabilities"].map(name => [name, path.resolve(__dirname, `src/${name}.ts`)])),
      formats: ["es", "cjs"], fileName: (format, name) => `${name}.${format === "es" ? "js" : "cjs"}`,
    },
    rollupOptions: { external: [/^echarts(?:\/|$)/, /^echarts-gl(?:\/|$)/, /^@deck.gl\//, /^d3$/, /^elkjs(?:\/|$)/] },
  },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
