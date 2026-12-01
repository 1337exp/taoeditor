import { defineConfig } from 'vite';
import demoConfig from './demo/vite.config.ts';

// Three entries, like TaoUX: no root import, so nothing that is not imported reaches a bundle.
// The start page, lab and demo are served in dev and are not part of the library build.
// Три входа, как у TaoUX: корневого импорта нет, поэтому не импортированное в сборку не попадает.
// Стартовая страница, лаборатория и демо доступны в dev и не входят в сборку библиотеки.
export default defineConfig(({ command }) => ({
    base: './',
    ...(command === 'serve' ? { plugins: demoConfig.plugins, resolve: demoConfig.resolve } : {}),
    build: {
        sourcemap: true,
        lib: {
            entry: { core: 'src/core/index.ts', editor: 'src/editor/index.ts', vue: 'src/vue/index.ts', 'vue-taoui': 'src/vue/taoui/index.ts' },
            formats: ['es'],
            fileName: (_format, name) => `${name}.js`,
        },
        rollupOptions: { external: [/^prosemirror-/, /^vue(\/|$)/, /^@1337exp\//] },
    },
}));
