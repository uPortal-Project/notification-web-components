import { defineConfig, devices } from '@playwright/test';

const inCi = process.env['CI'] !== undefined;

/** Tests of the built components in a page, in each browser engine (see e2e/portal.ts). */
export default defineConfig({
    testDir: 'e2e',
    fullyParallel: true,
    forbidOnly: inCi,
    reporter: inCi ? [['github'], ['html', { open: 'never' }]] : 'list',
    use: { trace: 'retain-on-failure' },
    projects: [
        {
            name: 'chromium',
            use: {
                ...devices['Desktop Chrome'],
                // CHROMIUM_PATH: a Chromium other than the one Playwright installs
                launchOptions: { executablePath: process.env['CHROMIUM_PATH'] },
            },
        },
        { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
        { name: 'webkit', use: { ...devices['Desktop Safari'] } },
        { name: 'phone', use: { ...devices['iPhone 15'] } },
    ],
});
