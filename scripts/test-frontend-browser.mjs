import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('node_modules/.cache/ms-playwright');
const channel = process.env.PULSOMX_BROWSER_CHANNEL;
if (channel && channel !== 'chrome') throw new Error('Canal no admitido; use chrome o Chromium predeterminado.');
const { chromium } = await import('playwright');
export const launchBrowser = () => chromium.launch({ ...(channel ? { channel } : {}), chromiumSandbox: true, headless: true, timeout: 15000 });
if (process.argv.includes('--probe')) {
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto('about:blank');
      console.log(`Playwright 1.58.2; ${channel ?? 'Chromium'} ${browser.version()}; sandbox habilitado; contexto efímero; about:blank aprobado.`);
    } finally { await context.close(); }
  } finally { await browser.close(); }
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.error('Uso: node scripts/test-frontend-browser.mjs --probe (solo disponibilidad). Suite funcional: npm run test:frontend.');
  process.exitCode = 1;
}
