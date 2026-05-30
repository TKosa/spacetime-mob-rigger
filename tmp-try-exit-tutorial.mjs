import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: false, slowMo: 60 });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForTimeout(1200);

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

if (await page.locator('#pause-unpause').count()) {
  const txt = ((await page.locator('#pause-unpause').textContent()) || '').toLowerCase();
  if (txt.includes('unpause')) {
    await page.locator('#pause-unpause').click().catch(() => {});
    await page.waitForTimeout(500);
  }
}

await page.mouse.click(720, 420);
await page.waitForTimeout(250);

const steps = [
  ['KeyW', 900], ['KeyD', 700], ['KeyW', 900], ['KeyA', 500],
  ['KeyW', 1200], ['ArrowRight', 700], ['ArrowUp', 1200],
  ['KeyD', 900], ['KeyW', 1200], ['KeyA', 800], ['KeyW', 1400],
  ['ArrowLeft', 700], ['ArrowUp', 1300], ['KeyD', 900],
];
for (const [k, ms] of steps) {
  await page.keyboard.down(k);
  await page.waitForTimeout(ms);
  await page.keyboard.up(k);
  await page.waitForTimeout(120);
}

for (const pt of [[1100,180],[1180,240],[1240,300],[1020,340]]) {
  await page.mouse.click(pt[0], pt[1]);
  await page.waitForTimeout(400);
}

const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim();
const exitedTutorial = !body.includes('TUTORIAL HOUSE (TOWN)');

await page.screenshot({ path: '/home/sword/projects/mmo/tmp/try-exit-tutorial.png', fullPage: true });

console.log(JSON.stringify({
  exitedTutorial,
  containsTutorialLabel: body.includes('TUTORIAL HOUSE (TOWN)'),
  hudPreview: body.slice(0, 1200),
  screenshot: '/home/sword/projects/mmo/tmp/try-exit-tutorial.png'
}, null, 2));

// Leave this browser open for user inspection
await new Promise(() => {});
