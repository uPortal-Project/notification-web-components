/**
 * Runs the specs in e2e/ against the last published Vue components (1.0.4), fetching them, and the
 * Vue that uPortal-start serves with them, into .legacy/ first. They are only test
 * subjects: package.json doesn't list them, so an install doesn't bring Vue 2 along.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const PACKAGES = {
    'notification-banner': [
        '@uportal/notification-banner@1.0.4',
        'sha512-/kDdJtAhHM1PLqicCcD2Gn6lZgcDsxQwu1JV1b0w4sKrfMygtP+covoxfoSOkztqrOmzyIF5UJkUpjqM4/8mLQ==',
    ],
    'notification-icon': [
        '@uportal/notification-icon@1.0.4',
        'sha512-41Ri0JewFs9k0bhEVcrZInWTjBRE44cDb1KEXF2sQVtgnCwLX4bZ9GJAKFreEU0b8g58VQ1lZGQ0Cmah+45Gqg==',
    ],
    'notification-list': [
        '@uportal/notification-list@1.0.4',
        'sha512-XCinD9fcIGV+V3lct6isq5bm6Z2qPFTDX+OGNjbM5A2/mgz0TgCcctYgS5Le0cU7KlgJ+LqAcKVR91UlurBbWA==',
    ],
    'notification-modal': [
        '@uportal/notification-modal@1.0.4',
        'sha512-FATFlIhYpMil/RVF47SPftHY/+adPSLoDKFGMZhG7jMSUBBtnIIvfFJPlLiTPOprrWhu7J993gNNq5ANXZ3AWg==',
    ],
    vue: [
        'vue@2.7.16',
        'sha512-4gCtFXaAA3zYZdTp5s4Hl2sozuySsgz4jy1EnpBHNfpMa9dK1ZCG7viqBPCwXtmgc8nHqUsAu3G4gtmXkkY3Sw==',
    ],
} as const;

const target = join(import.meta.dirname, '..', '.legacy');

for (const [name, [spec, integrity]] of Object.entries(PACKAGES)) {
    const directory = join(target, name);
    if (existsSync(join(directory, 'package.json'))) {
        continue;
    }
    rmSync(directory, { recursive: true, force: true });
    mkdirSync(directory, { recursive: true });
    const file = execFileSync('npm', ['pack', spec, '--silent', '--pack-destination', directory], {
        encoding: 'utf8',
    }).trim();
    const tarball = join(directory, file);
    const actual = `sha512-${createHash('sha512').update(readFileSync(tarball)).digest('base64')}`;
    if (actual !== integrity) {
        rmSync(directory, { recursive: true });
        throw new Error(`${spec} has the integrity ${actual}, not ${integrity}`);
    }
    execFileSync('tar', ['-xzf', file, '--strip-components=1'], { cwd: directory });
    rmSync(tarball);
}

// Arguments go on to Playwright: `npm run test:e2e:legacy -- --project chromium`
const { status } = spawnSync(
    process.execPath,
    [
        join(import.meta.dirname, '..', 'node_modules', '@playwright', 'test', 'cli.js'),
        'test',
        ...process.argv.slice(2),
    ],
    { stdio: 'inherit', env: { ...process.env, E2E_TARGET: 'legacy' } },
);
process.exitCode = status ?? 1;
