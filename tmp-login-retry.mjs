import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const logs = [];
const errors = [];
page.on('console', m => logs.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', e => errors.push(String(e)));

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle', timeout: 45000 });
await page.waitForTimeout(1000);

async function authText() {
  return ((await page.locator('#site-auth-button').textContent().catch(() => '')) || '').trim();
}

async function openAuthPanel() {
  if (await page.locator('#site-auth-button').count()) {
    await page.locator('#site-auth-button').click().catch(() => {});
    await page.waitForTimeout(400);
  }
}

async function loginAsd() {
  await openAuthPanel();
  if (await page.locator('#login-username').count() && await page.locator('#login-password').count()) {
    await page.locator('#login-username').fill('ASD');
    await page.locator('#login-password').fill('ASD');
    if (await page.locator('#btn-login').count()) {
      await page.locator('#btn-login').click();
      await page.waitForTimeout(2500);
      return true;
    }
  }
  return false;
}

async function loginAdmin1() {
  await openAuthPanel();
  if (await page.locator('#btn-admin1').count()) {
    await page.locator('#btn-admin1').click();
    await page.waitForTimeout(2500);
    return true;
  }
  return false;
}

let method = 'already-logged-in';
let before = await authText();
if (before.toLowerCase() === 'login') {
  method = 'ASD';
  const didAsd = await loginAsd();
  let afterAsd = await authText();
  if (!didAsd || afterAsd.toLowerCase() === 'login') {
    method = 'admin1-fallback';
    await loginAdmin1();
  }
}

const after = await authText();
const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim();
const status = await page.evaluate(() => {
  const out = [];
  for (const s of ['#auth-error','#auth-status','.error','.status','[role="alert"]']) {
    for (const el of document.querySelectorAll(s)) {
      const t = (el.textContent || '').trim();
      if (t) out.push({ s, t });
    }
  }
  return out;
});

await page.screenshot({ path: '/home/sword/projects/mmo/tmp/playwright-login-retry.png', fullPage: true });
await browser.close();

console.log(JSON.stringify({ before, after, method, loggedIn: after.toLowerCase() === 'logout', status, canvasCount: (body.match(/\bHP\b|\bMANA\b|\bSTAMINA\b/g) || []).length, bodyPreview: body.slice(0, 1000), logs: logs.slice(0,20), errors: errors.slice(0,20), screenshot: '/home/sword/projects/mmo/tmp/playwright-login-retry.png' }, null, 2));
