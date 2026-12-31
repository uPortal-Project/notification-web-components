/**
 * Builds each component, @uportal/<name>/src/<name>.ts, into @uportal/<name>/dist/<name>.js and a
 * minified <name>.min.js. Each file has everything the component needs and no import or export, so
 * a page can load it as a classic script, as portlet definitions do with `<script defer>`, or with
 * `type="module"`, as the Web Component portlet type of uPortal 6 does.
 */
import { copyFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite-plus';

const COMPONENTS = [
    'notification-banner',
    'notification-icon',
    'notification-list',
    'notification-modal',
];

const ENTRY = 'virtual:entry';

const root = join(import.meta.dirname, '..');

async function buildComponent(name: string, minify: boolean): Promise<void> {
    const source = join(root, '@uportal', name, 'src', `${name}.ts`);
    await build({
        configFile: false,
        root,
        logLevel: 'warn',
        plugins: [
            {
                // Runs the component's module without its exports, which only its tests use
                name: 'uportal:entry',
                resolveId: (id) => (id === ENTRY ? id : undefined),
                load: (id) => (id === ENTRY ? `import ${JSON.stringify(source)};` : undefined),
            },
        ],
        build: {
            outDir: join(root, '@uportal', name, 'dist'),
            emptyOutDir: false,
            target: 'es2022',
            minify,
            sourcemap: true,
            // The licenses of the libraries in the bundle
            license: { fileName: 'THIRD-PARTY-LICENSES.md' },
            modulePreload: false,
            rolldownOptions: {
                input: ENTRY,
                output: {
                    format: 'iife',
                    entryFileNames: minify ? `${name}.min.js` : `${name}.js`,
                },
            },
        },
    });
}

await Promise.all(
    COMPONENTS.map(async (name) => {
        rmSync(join(root, '@uportal', name, 'dist'), { recursive: true, force: true });
        await buildComponent(name, false);
        await buildComponent(name, true);
        copyFileSync(join(root, 'LICENSE'), join(root, '@uportal', name, 'dist', 'LICENSE'));
    }),
);
