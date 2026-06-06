import { chromium } from 'playwright';

const BROWSER = await chromium.launch({ headless: true, channel: 'chrome' });

// Desktop view
const PAGE = await BROWSER.newPage({ viewport: { width: 1440, height: 900 } });
await PAGE.goto('http://localhost:5173', { waitUntil: 'networkidle' });
await PAGE.waitForTimeout(1500);

// Dismiss welcome
const startBtn = PAGE.locator('button', { hasText: '开始扫描' });
if (await startBtn.isVisible()) { await startBtn.click(); await PAGE.waitForTimeout(500); }

await PAGE.screenshot({ path: '/tmp/rubiks-desktop.png', fullPage: false });
console.log('Desktop screenshot taken');

// Mobile view
await PAGE.setViewportSize({ width: 390, height: 844 });
await PAGE.waitForTimeout(500);
await PAGE.screenshot({ path: '/tmp/rubiks-mobile.png', fullPage: false });
console.log('Mobile screenshot taken');

await BROWSER.close();
console.log('Done');
