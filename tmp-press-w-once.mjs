import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: false, slowMo: 80 });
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
  await page.waitForTimeout(2000);
}

if (await page.locator('#pause-unpause').count()) {
  const txt = ((await page.locator('#pause-unpause').textContent()) || '').toLowerCase();
  if (txt.includes('unpause')) {
    await page.locator('#pause-unpause').click().catch(() => {});
    await page.waitForTimeout(300);
  }
}

await page.mouse.click(720, 420);
await page.waitForTimeout(200);
await page.keyboard.down('KeyW');
await page.waitForTimeout(500);
await page.keyboard.up('KeyW');

console.log('Pressed W once. Leaving browser open.');
await new Promise(() => {});
