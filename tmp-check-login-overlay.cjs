const { chromium } = require('playwright');

(async()=>{
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`));

  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.click('#site-auth-button').catch(() => {});
  await page.waitForTimeout(1500);

  const state = await page.evaluate(() => ({
    overlay: !!document.querySelector('#login-overlay'),
    username: !!document.querySelector('#login-username'),
    authButton: (document.querySelector('#site-auth-button')?.textContent || '').trim(),
    bodyPreview: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 500),
  }));

  console.log(JSON.stringify({ state, logs: logs.slice(0, 40) }, null, 2));
  await browser.close();
})();
