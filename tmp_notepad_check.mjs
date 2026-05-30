import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const logs = [];
page.on('console', msg => logs.push(`[${msg.type()}] ${msg.text()}`));
page.on('pageerror', err => logs.push(`[pageerror] ${err.message}`));

await page.goto('http://127.0.0.1:4173/notepad.html', { waitUntil: 'networkidle' });
await page.click('button[data-action="toggle-settings"]');
await page.selectOption('select[data-role="storage-mode"]', 'spacetime');
await page.waitForTimeout(3500);

const modeBadge = await page.locator('.tnp-mode-badge').textContent();
const title = await page.title();
const rows = await page.locator('.tnp-row').count();
const rowTexts = await page.locator('.tnp-row .tnp-text').allTextContents();

console.log(JSON.stringify({ modeBadge, title, rows, rowTexts, logs }, null, 2));
await browser.close();
