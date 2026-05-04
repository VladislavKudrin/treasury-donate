import { fileURLToPath, URL } from "node:url";
import { createLogger, defineConfig } from "vite";
import { nodePolyfills } from "vite-plugin-node-polyfills";
import topLevelAwait from "vite-plugin-top-level-await";
import wasm from "vite-plugin-wasm";

const libsodiumSumoModule = fileURLToPath(
  new URL(
    "./node_modules/libsodium-sumo/dist/modules-sumo-esm/libsodium-sumo.mjs",
    import.meta.url,
  ),
);

const suppressedWarningPatterns = [
  "Failed to load source map for",
  "points to missing source files",
];

const logger = createLogger();
const originalWarn = logger.warn;
const originalWarnOnce = logger.warnOnce;

logger.warn = (msg, options) => {
  if (suppressedWarningPatterns.some((pattern) => msg.includes(pattern))) {
    return;
  }

  originalWarn(msg, options);
};

logger.warnOnce = (msg, options) => {
  if (suppressedWarningPatterns.some((pattern) => msg.includes(pattern))) {
    return;
  }

  originalWarnOnce(msg, options);
};

export default defineConfig({
  base: "./",
  customLogger: logger,
  resolve: {
    alias: {
      "@anastasia-labs/cardano-multiplatform-lib-nodejs":
        "@anastasia-labs/cardano-multiplatform-lib-browser",
      "@emurgo/cardano-message-signing-nodejs":
        "@emurgo/cardano-message-signing-browser",
    },
  },
  build: {
    target: "esnext",
  },
  plugins: [
    {
      name: "libsodium-wrappers-sumo-fix",
      enforce: "pre",
      resolveId(source, importer) {
        if (
          source === "./libsodium-sumo.mjs" &&
          importer?.includes(
            "libsodium-wrappers-sumo/dist/modules-sumo-esm/libsodium-wrappers.mjs",
          )
        ) {
          return libsodiumSumoModule;
        }

        return null;
      },
    },
    nodePolyfills({
      include: ["buffer", "events", "url"],
      globals: {
        Buffer: true,
        global: true,
        process: false,
      },
    }),
    wasm(),
    topLevelAwait(),
  ],
  optimizeDeps: {
    include: [
      "@cardano-sdk/crypto",
      "@cardano-sdk/core",
      "@cardano-sdk/util",
      "@harmoniclabs/uplc",
      "@harmoniclabs/plutus-data",
      "@harmoniclabs/crypto",
      "@harmoniclabs/cbor",
      "@harmoniclabs/bytestring",
      "@harmoniclabs/pair",
      "buffer",
      "bech32",
      "events",
      "url",
      "lodash/isEqual.js",
      "lodash/isUndefined.js",
      "lodash/merge.js",
      "lodash/transform.js",
      "lodash/sum.js",
      "lodash/uniqWith.js",
      "lodash/groupBy.js",
      "lodash/last.js",
      "lodash/memoize.js",
      "lodash/orderBy.js",
      "lodash/uniq.js",
      "lodash/difference.js",
    ],
    exclude: [
      "@lucid-evolution/lucid",
      "@anastasia-labs/cardano-multiplatform-lib-browser",
    ],
    esbuildOptions: {
      plugins: [
        {
          name: "libsodium-wrappers-sumo-optimize-fix",
          setup(build) {
            build.onResolve({ filter: /^\.\/libsodium-sumo\.mjs$/ }, (args) => {
              if (
                args.importer.includes(
                  "libsodium-wrappers-sumo/dist/modules-sumo-esm/libsodium-wrappers.mjs",
                )
              ) {
                return { path: libsodiumSumoModule };
              }

              return null;
            });
          },
        },
      ],
    },
  },
});
