import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const logs = [];
page.on('console', m => logs.push(`${m.type()}: ${m.text()}`));

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle', timeout: 45000 });
await page.waitForTimeout(1000);

await page.locator('#site-auth-button').click();
await page.waitForTimeout(400);

let clicked = false;
if (await page.locator('#btn-admin1').count()) {
  clicked = true;
  await page.locator('#btn-admin1').click();
}

await page.waitForTimeout(3500);

const state = await page.evaluate(() => {
  const auth = (document.querySelector('#site-auth-button')?.textContent || '').trim();
  const body = (document.body.innerText || '').replace(/\s+/g, ' ').trim();
  const status = [];
  for (const s of ['#auth-error','#auth-status','.error','.status','[role="alert"]']) {
    document.querySelectorAll(s).forEach(el => {
      const t = (el.textContent || '').trim();
      if (t) status.push({ s, t });
    });
  }
  return { auth, bodyPreview: body.slice(0, 1000), status, canvasCount: document.querySelectorAll('canvas').length };
});

await page.screenshot({ path: '/home/sword/projects/mmo/tmp/playwright-admin1-login-check.png', fullPage: true });
await browser.close();

console.log(JSON.stringify({ clickedAdmin1: clicked, state, logs: logs.slice(0,20), screenshot: '/home/sword/projects/mmo/tmp/playwright-admin1-login-check.png' }, null, 2));
