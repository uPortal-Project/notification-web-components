import { defineConfig } from 'vite-plus';
import { playwright } from 'vite-plus/test/browser-playwright';

/** The TypeScript shared by the components, and the components themselves. */
const sources = ['src/**', '@uportal/*/src/**'];

// `vp build` isn't used: scripts/build.ts builds each component on its own.
export default defineConfig({
    test: {
        // Restore globals stubbed with vi.stubGlobal (fetch) after every test
        unstubGlobals: true,
        projects: [
            {
                extends: true,
                test: {
                    name: 'unit',
                    include: sources.map((path) => `${path}/*.unit.test.ts`),
                    environment: 'node',
                },
            },
            {
                extends: true,
                // Vite bundles these before the tests. When it finds one during a run it reloads the
                // page, and the run can hang.
                optimizeDeps: {
                    include: [
                        '@xstate/graph',
                        'axe-core',
                        'date-fns/format',
                        'date-fns/formatDistanceToNow',
                        'date-fns/isPast',
                        'dompurify',
                        'lit',
                        'lit/directive.js',
                        'lit/directives/keyed.js',
                        'lit/directives/repeat.js',
                        'lit/directives/style-map.js',
                        'xstate',
                    ],
                },
                test: {
                    name: 'browser',
                    include: sources.map((path) => `${path}/*.browser.test.ts`),
                    browser: {
                        enabled: true,
                        headless: true,
                        // CHROMIUM_PATH: a Chromium other than the one Playwright installs
                        provider: playwright({
                            launchOptions: { executablePath: process.env['CHROMIUM_PATH'] },
                        }),
                        instances: [{ browser: 'chromium' }],
                        screenshotFailures: false,
                    },
                },
            },
        ],
        coverage: {
            provider: 'v8',
            include: sources.map((path) => `${path}/*.ts`),
            exclude: ['**/*.test.ts', 'src/test-support/**'],
            reporter: ['text', 'html', 'lcov'],
            // Every file, not only the total
            thresholds: {
                perFile: true,
                lines: 90,
                branches: 90,
                functions: 90,
                statements: 90,
            },
        },
    },
    lint: {
        ignorePatterns: [
            '@uportal/*/dist/**',
            'coverage/**',
            'node_modules/**',
            '.legacy/**',
            'playwright-report/**',
        ],
        // uportal/logical-css: no physical CSS (margin-left, text-align: right), so the
        // components mirror on a right-to-left page (src/lint/logical-css.ts)
        jsPlugins: ['./src/lint/logical-css.ts'],
        rules: { 'uportal/logical-css': 'error' },
        categories: {
            correctness: 'error',
            suspicious: 'error',
            perf: 'error',
        },
        options: {
            typeAware: true,
            typeCheck: true,
            denyWarnings: true,
            reportUnusedDisableDirectives: 'error',
        },
        overrides: [
            {
                // Tests narrow DOM queries and mocks on purpose; a wrong guess fails the test
                files: ['**/*.test.ts', 'src/test-support/**', 'e2e/**'],
                rules: { 'typescript/no-unsafe-type-assertion': 'off' },
            },
        ],
    },
    fmt: {
        ignorePatterns: [
            '@uportal/*/dist/**',
            'coverage/**',
            'node_modules/**',
            '.legacy/**',
            'playwright-report/**',
            'test-results/**',
            'package-lock.json',
            '**/*.md',
        ],
        singleQuote: true,
        printWidth: 100,
    },
});
