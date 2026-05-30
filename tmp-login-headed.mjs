import { chromium } from 'playwright';

const step = [];
function log(s){ step.push(`${new Date().toISOString()} ${s}`); }

try {
  const browser = await chromium.launch({ headless: false, slowMo: 250 });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  log('launched headed browser');

  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(1200);
  log('loaded page');

  const authBtn = page.locator('#site-auth-button');
  log(`auth count=${await authBtn.count()}`);
  log(`auth text before='${((await authBtn.textContent())||'').trim()}'`);

  await authBtn.click();
  await page.waitForTimeout(700);
  log('clicked auth button');

  const u = page.locator('#login-username');
  const p = page.locator('#login-password');
  const login = page.locator('#btn-login');
  const admin1 = page.locator('#btn-admin1');
  log(`username count=${await u.count()} visible=${await u.isVisible().catch(()=>false)}`);
  log(`password count=${await p.count()} visible=${await p.isVisible().catch(()=>false)}`);
  log(`btn-login count=${await login.count()} visible=${await login.isVisible().catch(()=>false)}`);
  log(`btn-admin1 count=${await admin1.count()} visible=${await admin1.isVisible().catch(()=>false)}`);

  if (await u.count()) await u.fill('ASD');
  if (await p.count()) await p.fill('ASD');
  if (await login.count()) {
    await login.click();
    log('clicked btn-login');
    await page.waitForTimeout(2500);
  }

  const authAfter = ((await authBtn.textContent())||'').trim();
  log(`auth after login='${authAfter}'`);

  if (authAfter.toLowerCase() === 'login' && await admin1.count()) {
    await authBtn.click().catch(()=>{});
    await page.waitForTimeout(400);
    await admin1.click();
    log('clicked btn-admin1 fallback');
    await page.waitForTimeout(2500);
    log(`auth after admin1='${((await authBtn.textContent())||'').trim()}'`);
  }

  await page.screenshot({ path: '/home/sword/projects/mmo/tmp/login-headed-final.png', fullPage: true });
  log('saved screenshot');

  await browser.close();
  console.log(JSON.stringify({ ok: true, step }, null, 2));
} catch (e) {
  console.log(JSON.stringify({ ok: false, error: String(e), step }, null, 2));
}
