import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const consoleMsgs = [];
const pageErrors = [];
page.on('console', m => consoleMsgs.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', e => pageErrors.push(String(e)));

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle', timeout: 45000 });
await page.waitForTimeout(800);
await page.locator('#site-auth-button').click();
await page.waitForTimeout(400);
await page.locator('#login-username').fill('ASD');
await page.locator('#login-password').fill('ASD');
await page.locator('#btn-register').click();
await page.waitForTimeout(3500);

const result = await page.evaluate(() => {
  const text = (document.body.innerText || '').replace(/\s+/g, ' ').trim();
  const loginVisible = !!document.querySelector('#btn-login');
  const registerVisible = !!document.querySelector('#btn-register');
  const authBtnText = (document.querySelector('#site-auth-button')?.textContent || '').trim();
  const status = [];
  for (const sel of ['#auth-error','#auth-status','.error','.status','[role="alert"]']) {
    for (const el of document.querySelectorAll(sel)) {
      const t = (el.textContent || '').trim();
      if (t) status.push({ sel, text: t });
    }
  }
  return { textPreview: text.slice(0, 1400), loginVisible, registerVisible, authBtnText, status };
});

await page.screenshot({ path: '/home/sword/projects/mmo/tmp/register-asd-submitted.png', fullPage: true });
await browser.close();
console.log(JSON.stringify({ result, consoleMsgs: consoleMsgs.slice(0,20), pageErrors: pageErrors.slice(0,20), screenshot: '/home/sword/projects/mmo/tmp/register-asd-submitted.png' }, null, 2));
