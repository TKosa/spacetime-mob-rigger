import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const logs = [];
page.on('console', m => logs.push(`${m.type()}: ${m.text()}`));

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle', timeout: 45000 });
await page.waitForTimeout(1000);

// Ensure auth panel open if needed.
const siteAuth = page.locator('#site-auth-button');
if (await siteAuth.count()) {
  const txt = ((await siteAuth.first().textContent()) || '').trim().toLowerCase();
  if (txt === 'login') {
    await siteAuth.first().click();
    await page.waitForTimeout(500);

    if (await page.locator('#btn-admin1').count()) {
      await page.locator('#btn-admin1').click();
      await page.waitForTimeout(2000);
    } else if (await page.locator('#login-username').count() && await page.locator('#login-password').count()) {
      await page.locator('#login-username').fill('ASD');
      await page.locator('#login-password').fill('ASD');
      if (await page.locator('#btn-login').count()) {
        await page.locator('#btn-login').click();
        await page.waitForTimeout(2000);
      }
    }
  }
}

// Try to focus play surface.
if (await page.locator('#pixi-stage').count()) {
  await page.locator('#pixi-stage').click({ position: { x: 400, y: 300 } }).catch(() => {});
} else {
  await page.mouse.click(720, 450);
}

// Unpause if pause button visible.
if (await page.locator('#pause-unpause').count()) {
  const btnText = ((await page.locator('#pause-unpause').textContent()) || '').trim().toLowerCase();
  if (btnText.includes('unpause')) {
    await page.locator('#pause-unpause').click().catch(() => {});
    await page.waitForTimeout(300);
  }
}

// Movement burst.
const sequence = [
  ['KeyW', 500],
  ['KeyD', 500],
  ['KeyS', 500],
  ['KeyA', 500],
  ['ArrowUp', 400],
  ['ArrowRight', 400],
];
for (const [key, ms] of sequence) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
  await page.waitForTimeout(120);
}

const summary = await page.evaluate(() => {
  const body = (document.body?.innerText || '').replace(/\s+/g, ' ').trim();
  const auth = (document.querySelector('#site-auth-button')?.textContent || '').trim();
  const map = (document.querySelector('#map-info')?.textContent || '').trim();
  return {
    authButton: auth,
    mapInfo: map,
    bodyPreview: body.slice(0, 800),
    canvasCount: document.querySelectorAll('canvas').length,
  };
});

await page.screenshot({ path: '/home/sword/projects/mmo/tmp/playwright-move-attempt.png', fullPage: true });
await browser.close();

console.log(JSON.stringify({ summary, logs: logs.slice(0, 20), screenshot: '/home/sword/projects/mmo/tmp/playwright-move-attempt.png' }, null, 2));
