import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle', timeout: 45000 });
await page.waitForTimeout(1500);

const info = await page.evaluate(() => {
  const buttons = [...document.querySelectorAll('button')].map((b, i) => ({
    i,
    text: (b.textContent || '').trim(),
    id: b.id,
    class: String(b.className || ''),
  }));
  const inputs = [...document.querySelectorAll('input,textarea,select')].map((el, i) => ({
    i,
    tag: el.tagName.toLowerCase(),
    type: el.type || '',
    id: el.id,
    name: el.name,
    placeholder: el.placeholder,
    aria: el.getAttribute('aria-label') || '',
    hidden: el.offsetParent === null,
  }));
  const authNodes = [...document.querySelectorAll('*')]
    .filter((el) => /login|register|auth|password|username/i.test(`${el.id || ''} ${String(el.className || '')} ${el.textContent || ''}`))
    .slice(0, 80)
    .map((el) => ({
      tag: el.tagName,
      id: el.id,
      class: String(el.className || ''),
      text: (el.textContent || '').trim().slice(0, 120),
    }));
  return { buttons, inputs, authNodes };
});

console.log(JSON.stringify(info, null, 2));
await page.screenshot({ path: '/home/sword/projects/mmo/tmp/register-asd-dom-scan.png', fullPage: true });
await browser.close();
