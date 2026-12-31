import { defineConfig, devices } from '@playwright/test';

/** Vẽ bằng card đồ họa thật thay cho bộ giả lập phần mềm. */
const GPU_ARGS = ['--ignore-gpu-blocklist', '--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])];

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  timeout: 60_000,
  // WebKit trên Windows dịch shader chậm, có lúc riêng một lần chụp đã mất hơn 5 giây.
  expect: { timeout: 15_000 },
  // Địa chỉ quy ước: các tệp được lấy thẳng từ dist/, xem tests/e2e/film.ts.
  use: { baseURL: 'http://localhost/', viewport: { width: 1280, height: 720 }, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', channel: 'chrome', launchOptions: { args: GPU_ARGS } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 720 } } },
  ],
});
