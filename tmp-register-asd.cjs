const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const logs = [];
  page.on('console', m => logs.push(`${m.type()}: ${m.text()}`));

  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle', timeout: 45000 });

  const loginBtn = page.getByRole('button', { name: /^Login$/i });
  if (await loginBtn.count()) {
    await loginBtn.first().click({ timeout: 3000 }).catch(() => {});
  }

  const userCandidates = [
    page.getByLabel(/username/i),
    page.getByPlaceholder(/username/i),
    page.locator('input[name*=user i], input[id*=user i]').first(),
    page.locator('input[type="text"]').first()
  ];
  const passCandidates = [
    page.getByLabel(/password/i),
    page.getByPlaceholder(/password/i),
    page.locator('input[type="password"]').first()
  ];

  let userFilled = false;
  for (const loc of userCandidates) {
    if (await loc.count()) {
      try { await loc.fill('ASD'); userFilled = true; break; } catch {}
    }
  }

  let passFilled = false;
  for (const loc of passCandidates) {
    if (await loc.count()) {
      try { await loc.fill('ASD'); passFilled = true; break; } catch {}
    }
  }

  const registerBtn = page.getByRole('button', { name: /^Register$/i });
  let clickedRegister = false;
  if (await registerBtn.count()) {
    await registerBtn.first().click({ timeout: 5000 });
    clickedRegister = true;
  }

  await page.waitForTimeout(3000);

  const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim();
  const maybeStatus = await page.evaluate(() => {
    const selectors = ['.error','.status','.message','.toast','[role="alert"]','#auth-error','#auth-status'];
    const out = [];
    for (const s of selectors) {
      for (const el of document.querySelectorAll(s)) {
        const t = (el.textContent || '').trim();
        if (t) out.push({ selector: s, text: t });
      }
    }
    return out.slice(0, 10);
  });

  await page.screenshot({ path: '/home/sword/projects/mmo/tmp/register-asd-result.png', fullPage: true });
  await browser.close();

  console.log(JSON.stringify({
    userFilled,
    passFilled,
    clickedRegister,
    status: maybeStatus,
    bodyPreview: body.slice(0, 1200),
    logs: logs.slice(0, 20),
    screenshot: '/home/sword/projects/mmo/tmp/register-asd-result.png'
  }, null, 2));
})();
