import { defineConfig, loadEnv, type PluginOption } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import mkcert from "vite-plugin-mkcert";
import path from "node:path";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

export default defineConfig(({ mode }) => {
	const rootEnv = loadEnv(mode, path.resolve(__dirname, ".."), "");
	for (const [key, value] of Object.entries(rootEnv)) {
		if (key.startsWith("VITE_")) {
			process.env[key] = value;
		}
	}

	const enableHttps = rootEnv.VITE_DEV_HTTPS !== "false";
	const plugins: PluginOption[] = [
		// Please make sure that '@tanstack/router-plugin' is passed before '@vitejs/plugin-react'
		tanstackRouter({
			target: "react",
			autoCodeSplitting: true,
		}),
		react(),
		tailwindcss(),
	];
	if (enableHttps) {
		plugins.splice(1, 0, mkcert());
	}

  return {
		plugins,
		resolve: {
			alias: {
				"@": path.resolve(__dirname, "./src"),
				"@shared": path.resolve(__dirname, "../shared/src"),
			},
		},
		server: {
			https: enableHttps ? {} : false,
			proxy: {
				"/api": {
					target: "http://localhost:3000",
					changeOrigin: true,
				},
			},
		},
	};
});
