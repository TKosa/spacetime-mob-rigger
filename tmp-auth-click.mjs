import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle', timeout: 45000 });
await page.waitForTimeout(1200);

await page.locator('#site-auth-button').click();
await page.waitForTimeout(2500);

const state = await page.evaluate(() => {
  const buttons = [...document.querySelectorAll('button')].map((b) => ({ id: b.id, text: (b.textContent || '').trim() }));
  const inputs = [...document.querySelectorAll('input,textarea,select')].map((el) => ({
    tag: el.tagName.toLowerCase(), type: el.type || '', id: el.id, name: el.name,
    placeholder: el.placeholder || '', hidden: el.offsetParent === null,
  }));
  return {
    url: location.href,
    title: document.title,
    buttons,
    inputs,
    bodyPreview: (document.body.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 1200),
  };
});

console.log(JSON.stringify(state, null, 2));
await page.screenshot({ path: '/home/sword/projects/mmo/tmp/auth-after-login-click.png', fullPage: true });
await browser.close();
