import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const logs = [];
const errors = [];
page.on('console', m => logs.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', e => errors.push(String(e)));

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForTimeout(1200);

const authBtn = page.locator('#site-auth-button');
const before = ((await authBtn.textContent()) || '').trim();

if (before.toLowerCase() === 'login') {
  await authBtn.click();
  await page.waitForSelector('#login-username', { timeout: 5000 });
  await page.locator('#login-username').fill('ASD');
  await page.locator('#login-password').fill('ASD');
  await page.locator('#btn-login').first().click();
  await page.waitForTimeout(3500);
}

const afterLogin = ((await authBtn.textContent()) || '').trim();

if (afterLogin.toLowerCase() === 'logout') {
  await page.mouse.click(700, 430);
  const keys = ['KeyW', 'KeyD', 'KeyS', 'KeyA'];
  for (const key of keys) {
    await page.keyboard.down(key);
    await page.waitForTimeout(350);
    await page.keyboard.up(key);
    await page.waitForTimeout(150);
  }
}

const summary = await page.evaluate(() => {
  const txt = (document.body.innerText || '').replace(/\s+/g, ' ').trim();
  return {
    authButton: (document.querySelector('#site-auth-button')?.textContent || '').trim(),
    hasLoginOverlay: !!document.querySelector('#login-overlay'),
    hasUsernameInput: !!document.querySelector('#login-username'),
    hudPreview: txt.slice(0, 900),
    canvasCount: document.querySelectorAll('canvas').length,
  };
});

await page.screenshot({ path: '/home/sword/projects/mmo/tmp/playwright-login-and-move-fixed.png', fullPage: true });
await browser.close();

console.log(JSON.stringify({ before, afterLogin, summary, logs: logs.slice(0,20), errors: errors.slice(0,20), screenshot: '/home/sword/projects/mmo/tmp/playwright-login-and-move-fixed.png' }, null, 2));
