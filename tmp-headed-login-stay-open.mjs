import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: false, slowMo: 120 });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForTimeout(1000);

const authBtn = page.locator('#site-auth-button');
const authText = ((await authBtn.textContent()) || '').trim().toLowerCase();

if (authText === 'login') {
  await authBtn.click();
  await page.waitForSelector('#login-username', { timeout: 6000 });
  await page.locator('#login-username').fill('ASD');
  await page.locator('#login-password').fill('ASD');
  await page.locator('#btn-login').first().click();
  await page.waitForTimeout(2500);
}

console.log('Headed browser open and login attempted. Keeping window open.');

process.on('SIGTERM', async () => {
  await browser.close();
  process.exit(0);
});
process.on('SIGINT', async () => {
  await browser.close();
  process.exit(0);
});

await new Promise(() => {});
