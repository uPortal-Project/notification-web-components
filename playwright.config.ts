import { defineConfig, devices } from '@playwright/test';
import { LEGACY, type ScriptType } from './e2e/portal';

const inCi = process.env['CI'] !== undefined;

const BROWSERS = {
    chromium: {
        ...devices['Desktop Chrome'],
        // CHROMIUM_PATH: a Chromium other than the one Playwright installs
        launchOptions: { executablePath: process.env['CHROMIUM_PATH'] },
    },
    firefox: devices['Desktop Firefox'],
    webkit: devices['Desktop Safari'],
    phone: devices['iPhone 15'],
};

const browsers = Object.entries(BROWSERS);

/**
 * Tests of the built components in a page, in each browser engine (see e2e/portal.ts). The page
 * loads the script as a classic one in the projects chromium, firefox, webkit and phone, and as a
 * module in chromium-module and so on. Version 1 has only classic scripts.
 */
export default defineConfig<{ scriptType: ScriptType }>({
    testDir: 'e2e',
    fullyParallel: true,
    forbidOnly: inCi,
    reporter: inCi ? [['github'], ['html', { open: 'never' }]] : 'list',
    use: { trace: 'retain-on-failure' },
    projects: [
        ...browsers.map(([name, use]) => ({ name, use })),
        ...(LEGACY ? [] : browsers).map(([name, use]) => ({
            name: `${name}-module`,
            use: { ...use, scriptType: 'module' as const },
        })),
    ],
});
