import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import type { Plugin } from "vite";

// https://vitejs.dev/config/
function omitExternalOnnxAsyncifyWasm(): Plugin {
  return {
    name: "omit-external-onnxruntime-asyncify-wasm",
    generateBundle(_options, bundle) {
      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type !== "asset") continue;
        const assetName = output.name ?? fileName.split("/").pop() ?? fileName;
        if (/^ort-wasm-simd-threaded\.asyncify(?:-[^.]+)?\.wasm$/.test(assetName)) {
          delete bundle[fileName];
        }
      }
    },
  };
}

export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    omitExternalOnnxAsyncifyWasm(),
    mode === "development" && componentTagger(),
  ].filter(Boolean),
  worker: {
    format: "es",
    plugins: () => [omitExternalOnnxAsyncifyWasm()],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
  optimizeDeps: {
    include: ["react", "react-dom", "react-dom/client", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
}));
