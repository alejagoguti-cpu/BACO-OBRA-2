// Capturas de la app en celular (390x844). Uso: node tools/qa_movil.mjs <carpeta> [base]
import puppeteer from 'puppeteer-core';
const OUT = process.argv[2] || '.';
const BASE = process.argv[3] || 'http://127.0.0.1:5199/BACO-OBRA-2/';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 240000, args: ['--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage(); p.on('framenavigated', () => {});
await p.emulate({ viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1' });
const err = []; p.on('pageerror', e => err.push(e.message.slice(0, 120)));
const rutas = [['inventario', '?demo#inventario'], ['bandeja', '?demo#bandeja'], ['panel', '?demo#panel']];
for (const [n, q] of rutas) {
  await p.goto(BASE + q, { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
  await new Promise(r => setTimeout(r, 6000)); await p.waitForFunction(() => { const l = document.getElementById('loading'); return !l || l.hidden || getComputedStyle(l).display === 'none' || getComputedStyle(l).opacity === '0'; }, { timeout: 20000, polling: 1500 }).catch(() => console.log(n, 'loader sigue'));
  await p.addStyleTag({ content: '*{animation:none!important;transition:none!important} #loading{display:none!important}' }).catch(() => {}); await new Promise(r => setTimeout(r, 800)); await p.screenshot({ path: `${OUT}/${n}.png` }).catch(e => console.log(n, 'fallo captura', e.message.slice(0, 60)));
  if (process.env.SCROLL) for (let i = 1; i <= +process.env.SCROLL; i++) { await p.evaluate((y) => { const g = document.querySelector('.page'); if (g) g.scrollTop = y; }, i * 700); await new Promise(r => setTimeout(r, 600)); await p.screenshot({ path: `${OUT}/${n}_${i}.png` }); }
  console.log(n, 'ok');
}
console.log('errores', err.slice(0, 5).join(' | ') || 'ninguno'); await b.close();
