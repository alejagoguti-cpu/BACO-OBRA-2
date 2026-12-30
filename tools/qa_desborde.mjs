// Detecta textos que se salen de su caja o de la pantalla en celular (390x844). Uso: node tools/qa_desborde.mjs [base]
import puppeteer from 'puppeteer-core';
const BASE = process.argv[2] || 'http://127.0.0.1:5199/BACO-OBRA-2/';
const W = +(process.env.ANCHO || 390);
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 240000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.emulate({ viewport: { width: W, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } });
const rutas = (process.env.RUTAS || 'panel,avance,novedades,resumen,plan,entregables,equipo,qr,asistente').split(',');
for (const r of rutas) {
  await p.goto(BASE + '?demo#' + r, { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
  await new Promise((s) => setTimeout(s, 9000));
  await p.addStyleTag({ content: '*{animation:none!important;transition:none!important} #loading{display:none!important}' }).catch(() => {});
  const res = await p.evaluate((ancho) => {
    const out = [];
    const vis = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
    const scrollable = (e) => { for (let n = e.parentElement; n; n = n.parentElement) { const s = getComputedStyle(n); if (/(auto|scroll)/.test(s.overflowX) && n.scrollWidth > n.clientWidth + 1) return true; } return false; };
    const raiz = document.querySelector('.page') || document.body;
    for (const e of raiz.querySelectorAll('*')) {
      if (!vis(e) || e.closest('svg') || e.closest('#rail,#topbar')) continue;
      const txt = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!txt) continue;
      const r = e.getBoundingClientRect(), s = getComputedStyle(e);
      const sale = r.right > ancho + 1 || r.left < -1;
      const corta = e.scrollWidth > e.clientWidth + 1 && s.overflowX !== 'visible' && s.textOverflow !== 'ellipsis' && !/(auto|scroll)/.test(s.overflowX);
      const elipsis = s.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1;
      const fuera = e.parentElement && r.right > e.parentElement.getBoundingClientRect().right + 2 && !scrollable(e) && s.position !== 'absolute';
      if ((sale && !scrollable(e)) || corta || fuera || elipsis) out.push({ t: e.textContent.trim().slice(0, 48), cls: e.className?.toString().slice(0, 30) || e.tagName, tipo: sale ? 'pantalla' : corta ? 'cortado' : elipsis ? 'elipsis' : 'caja', r: Math.round(r.right) });
    }
    out.push({ t: '(scrollWidth página)', cls: 'doc', tipo: document.documentElement.scrollWidth > ancho ? 'DESBORDA' : 'ok', r: document.documentElement.scrollWidth });
    return out;
  }, W);
  console.log('\n== ' + r);
  for (const x of res.slice(0, 25)) console.log(`  [${x.tipo}] ${x.cls} · "${x.t}" · right=${x.r}`);
}
await b.close();
