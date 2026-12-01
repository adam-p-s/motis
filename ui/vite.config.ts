import { sveltekit } from '@sveltejs/kit/vite';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), '');

	const backendProxy: Record<string, any> = env.DEV_BACKEND
		? Object.fromEntries(
				['^/api/v[0-9]+/', '^/tiles/'].map((prefix) => [
					prefix,
					{
						target: env.DEV_BACKEND,
						changeOrigin: true,
						configure: (proxy: any) => {
							proxy.on('proxyReq', (proxyReq: any) => {
								if (env.DEV_BASIC_AUTH) {
									proxyReq.setHeader('Authorization', `Basic ${env.DEV_BASIC_AUTH}`);
								}
							});
						}
					}
				])
			)
		: {};

	return {
		plugins: [sveltekit()],
		test: {
			include: ['src/**/*.{test,spec}.{js,ts}']
		},
		server: {
			fs: { strict: false },
			proxy: {
				'/mapterhorn/': {
					changeOrigin: true,
					target: 'https://tiles.mapterhorn.com',
					rewrite: (path: string) => path.replace(/^\/mapterhorn/, '')
				},
				...backendProxy
			}
		},
		build: {
			sourcemap: true,
			license: {
				fileName: 'THIRD_PARTY_LICENSES.md'
			},
			rollupOptions: {
				output: {
					manualChunks: (id: string) => {
						if (id.includes('node_modules')) {
							if (id.includes('deck.gl')) return 'deck-vendor';
							if (id.includes('svelte')) return 'svelte-vendor';
							if (id.includes('luma.gl')) return 'luma-vendor';
							if (id.includes('.gl')) return 'gl-vendor';
							return 'other-vendor';
						}
					}
				}
			}
		}
	};
});
