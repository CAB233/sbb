import { fileURLToPath, URL } from "node:url";
import vue from "@vitejs/plugin-vue";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const BUNDLED_FONTS_PATH = fileURLToPath(new URL("./src/styles/fonts.css", import.meta.url));
const SYSTEM_FONTS_PATH = fileURLToPath(new URL("./src/styles/fonts-system.css", import.meta.url));

function systemFontsPlugin(enabled: boolean): Plugin {
  return {
    name: "system-fonts-alias",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (!enabled) {
        return null;
      }
      const resolved = await this.resolve(source, importer, {
        ...options,
        skipSelf: true,
      });
      if (resolved !== null && resolved.id.split("?")[0] === BUNDLED_FONTS_PATH) {
        return SYSTEM_FONTS_PATH;
      }
      return null;
    },
  };
}

export default defineConfig(({ mode }) => {
  const systemFonts = process.env.VITE_SYSTEM_FONTS === "1" || mode === "system-fonts";

  return {
    base: "./",
    css: {
      modules: {
        localsConvention: "camelCaseOnly",
      },
    },
    resolve: {
      alias: systemFonts ? [{ find: BUNDLED_FONTS_PATH, replacement: SYSTEM_FONTS_PATH }] : [],
    },
    plugins: [
      systemFontsPlugin(systemFonts),
      vue(),
      VitePWA({
        registerType: "autoUpdate",
        injectRegister: "script-defer",
        pwaAssets: {
          config: true,
          injectThemeColor: false,
        },
        manifest: {
          name: "sing-box dashboard",
          short_name: "sing-box",
          description: "Web dashboard for sing-box.",
          id: "./",
          start_url: "./",
          scope: "./",
          display: "standalone",
          theme_color: "#000000",
          background_color: "#000000",
          lang: "en",
          dir: "ltr",
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,woff2,svg,png,ico,webmanifest}"],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          navigateFallback: "index.html",
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          runtimeCaching: [],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    server: {
      port: 5173,
    },
  };
});
