/**
 * Builds each component into one classic script, @uportal/<name>/dist/<name>.js, and a minified
 * one, <name>.min.js. Portlet definitions load the script with a plain `<script defer>`, which
 * can't be an ES module or share a chunk with another component.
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

const root = join(import.meta.dirname, '..');

async function buildComponent(name: string, minify: boolean): Promise<void> {
    await build({
        configFile: false,
        root,
        logLevel: 'warn',
        build: {
            outDir: join(root, '@uportal', name, 'dist'),
            emptyOutDir: false,
            target: 'es2022',
            minify,
            sourcemap: true,
            // The licenses of the libraries in the bundle
            license: { fileName: 'THIRD-PARTY-LICENSES.md' },
            lib: {
                entry: join(root, '@uportal', name, 'src', `${name}.ts`),
                formats: ['iife'],
                // Only the custom element is public; an IIFE with exports needs a name
                name: `uportal_${name.replaceAll('-', '_')}`,
                fileName: () => (minify ? `${name}.min.js` : `${name}.js`),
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
