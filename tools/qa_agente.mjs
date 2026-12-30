// Pasada de QA: sitio publicado (sin sesión), desbordes a varios anchos, escape de HTML, accesibilidad y resize. Uso: node tools/qa_agente.mjs <carpeta>
import puppeteer from 'puppeteer-core';
const OUT = process.argv[2] || '.';
const LIVE = 'https://alejagoguti-cpu.github.io/BACO-OBRA-2/';
const DEV = 'http://127.0.0.1:5199/BACO-OBRA-2/';
const w = (ms) => new Promise((s) => setTimeout(s, ms));
const hallazgos = [];
const H = (sev, area, txt) => { hallazgos.push({ sev, area, txt }); console.log(`[${sev}] ${area}: ${txt}`); };
const ok = (txt) => console.log('  ok · ' + txt);
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 240000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const nueva = async (ancho, alto = 844, movil = true) => { const p = await b.newPage(); await p.emulate({ viewport: { width: ancho, height: alto, deviceScaleFactor: 2, isMobile: movil, hasTouch: movil } }); return p; };

/* ============ 1. SITIO PUBLICADO ============ */
console.log('\n== 1. Sitio publicado (390x844, sin sesión)');
{
  const p = await nueva(390); const fallos = [], cons = [], http = [];
  p.on('requestfailed', (r) => fallos.push(r.url().slice(0, 110) + ' ' + (r.failure()?.errorText ?? '')));
  p.on('response', (r) => { if (r.status() >= 400) http.push(r.status() + ' ' + r.url().slice(0, 110)); });
  p.on('console', (m) => { if (m.type() === 'error') cons.push(m.text().slice(0, 140)); });
  p.on('pageerror', (e) => cons.push('PAGEERROR ' + e.message.slice(0, 140)));
  await p.goto(LIVE, { waitUntil: 'domcontentloaded', timeout: 90000 }); await w(9000);
  await p.screenshot({ path: `${OUT}/live_login.png` });
  const info = await p.evaluate(() => ({ titulo: document.title, ancho: document.documentElement.scrollWidth, texto: document.body.innerText.slice(0, 260).replace(/\s+/g, ' '), lang: document.documentElement.lang, viewport: !!document.querySelector('meta[name=viewport]') }));
  console.log('  título:', info.titulo, '| lang:', info.lang || '(vacío)', '| viewport meta:', info.viewport);
  console.log('  texto visible:', info.texto);
  if (http.length) H('ALTA', 'Publicado', 'Respuestas HTTP con error: ' + [...new Set(http)].slice(0, 5).join(' · ')); else ok('sin 404/500 en la carga');
  if (fallos.length) H('MEDIA', 'Publicado', 'Peticiones fallidas: ' + [...new Set(fallos)].slice(0, 4).join(' · '));
  const c = [...new Set(cons)].filter((x) => !/GPU|WebGL|swiftshader|GroupMarker/i.test(x));
  if (c.length) H('MEDIA', 'Publicado', 'Errores de consola: ' + c.slice(0, 4).join(' · ')); else ok('sin errores de consola');
  if (info.ancho > 391) H('ALTA', 'Publicado', 'La página hace scroll horizontal en 390px (' + info.ancho + 'px)'); else ok('sin scroll horizontal');
  if (!info.lang) H('BAJA', 'Accesibilidad', 'Falta <html lang="es">');
  const r = await p.goto(LIVE + '?demo#panel', { waitUntil: 'domcontentloaded' }); await w(4000);
  const demoVisible = await p.evaluate(() => !!document.querySelector('.mi'));
  if (demoVisible) H('CRÍTICA', 'Seguridad', '?demo abre el panel SIN sesión en el sitio publicado'); else ok('?demo no da acceso en producción');
  await p.close();
}

/* ============ 2. DESBORDES A VARIOS ANCHOS ============ */
console.log('\n== 2. Desbordes por ancho (servidor de pruebas, ?demo)');
const RUTAS = ['panel', 'inventario', 'bandeja', 'avance', 'novedades', 'plan', 'resumen', 'equipo', 'entregables'];
for (const ancho of [320, 360, 430]) {
  const p = await nueva(ancho);
  for (const r of RUTAS) {
    await p.goto(DEV + '?demo#' + r, { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {}); await w(7000);
    await p.addStyleTag({ content: '*{animation:none!important;transition:none!important} #loading{display:none!important}' }).catch(() => {});
    const res = await p.evaluate((A) => {
      const out = []; const raiz = document.querySelector('.page') ?? document.body;
      const scrolla = (e) => { for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) if (/(auto|scroll)/.test(getComputedStyle(n).overflowX) && n.scrollWidth > n.clientWidth + 1) return true; return false; };
      for (const e of raiz.querySelectorAll('*')) {
        const s = getComputedStyle(e), rc = e.getBoundingClientRect(); if (s.display === 'none' || !rc.width || e.closest('svg') || e.closest('#rail,#topbar')) continue;
        if ((rc.right > A + 1 || rc.left < -1) && !scrolla(e) && s.position !== 'fixed') out.push((e.className?.toString().slice(0, 28) || e.tagName) + ' → ' + Math.round(rc.right));
      }
      return { n: out.length, ej: [...new Set(out)].slice(0, 3), doc: document.documentElement.scrollWidth };
    }, ancho);
    if (res.doc > ancho + 1 || res.n) H(res.doc > ancho + 1 ? 'ALTA' : 'MEDIA', `Ancho ${ancho}`, `#${r}: ${res.n} elementos fuera de pantalla, doc=${res.doc}px · ej: ${res.ej.join(' | ')}`);
    else ok(`${ancho}px #${r} sin desbordes`);
  }
  await p.close();
}

/* ============ 3. ESCAPE DE HTML (XSS) ============ */
console.log('\n== 3. Escape de HTML en pedidos/mensajes');
{
  const p = await nueva(390); let dialogo = false; p.on('dialog', async (d) => { dialogo = true; await d.dismiss(); });
  await p.goto(DEV + '?demo#bandeja', { waitUntil: 'domcontentloaded' }).catch(() => {}); await w(8000);
  await p.evaluate(() => localStorage.removeItem('baco-obra-pedidos-v1'));
  await p.reload({ waitUntil: 'domcontentloaded' }); await w(7000);
  const veneno = 'Necesito 3 cajas de <img src=x onerror=alert(1)> para hab 215 <script>alert(2)</script>';
  await p.type('#bdTxt', veneno); await p.click('.bd-send'); await w(900);
  await p.goto(DEV + '?demo#inventario', { waitUntil: 'domcontentloaded' }).catch(() => {}); await w(3000);
  const inyectado = await p.evaluate(() => !!document.querySelector('.bd-item img, .bd-item script, .bd-ent img'));
  if (dialogo || inyectado) H('CRÍTICA', 'Seguridad', 'XSS: el texto del mensaje se ejecuta/inyecta como HTML'); else ok('el texto malicioso se muestra escapado (sin <img>/<script> ni alert)');
  await p.goto(DEV + '?demo#panel', { waitUntil: 'domcontentloaded' }).catch(() => {}); await w(5000);
  const iny2 = await p.evaluate(() => !!document.querySelector('.mi img[src="x"], .mi script')); if (iny2 || dialogo) H('CRÍTICA', 'Seguridad', 'XSS en el inicio móvil'); else ok('inicio móvil escapa el contenido');
  await p.close();
}

/* ============ 4. ACCESIBILIDAD Y TOQUE (inicio móvil) ============ */
console.log('\n== 4. Accesibilidad y tamaño de toque (390px)');
{
  const p = await nueva(390);
  await p.goto(DEV + '?demo#panel', { waitUntil: 'domcontentloaded' }).catch(() => {}); await w(8000);
  const a = await p.evaluate(() => {
    const sinNombre = [...document.querySelectorAll('.mi button, .mi a, #rail a, #rail button')].filter((e) => !(e.getAttribute('aria-label') || e.textContent.trim() || e.getAttribute('title'))).map((e) => e.className || e.tagName).slice(0, 5);
    const chicos = [...document.querySelectorAll('.mi button, .mi a, #rail a, #rail button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 40 || r.height < 36) && getComputedStyle(e).display !== 'none'; }).map((e) => `${(e.className || e.tagName).toString().slice(0, 22)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`).slice(0, 6);
    const h1 = document.querySelectorAll('.mi h1').length, sinAlt = [...document.querySelectorAll('.mi img')].filter((i) => !i.alt).length;
    const input = document.getElementById('miq'); const conLabel = !!(input?.getAttribute('aria-label'));
    return { sinNombre, chicos, h1, sinAlt, conLabel };
  });
  if (a.sinNombre.length) H('MEDIA', 'Accesibilidad', 'Controles sin nombre accesible: ' + a.sinNombre.join(', ')); else ok('todos los botones/enlaces tienen nombre');
  if (a.chicos.length) H('BAJA', 'Táctil', 'Áreas de toque pequeñas (<40x36): ' + a.chicos.join(' · ')); else ok('áreas táctiles suficientes');
  if (a.sinAlt) H('BAJA', 'Accesibilidad', a.sinAlt + ' imágenes sin alt'); else ok('imágenes con alt');
  console.log(`  h1 en inicio: ${a.h1} · campo de búsqueda con etiqueta: ${a.conLabel}`);
  // hoja Más: teclado Esc y botón atrás
  await p.click('#btnMas'); await w(400);
  const abierta = await p.evaluate(() => !!document.querySelector('#masov'));
  await p.keyboard.press('Escape'); await w(300);
  const cierraEsc = await p.evaluate(() => !document.querySelector('#masov'));
  if (abierta && !cierraEsc) H('BAJA', 'Accesibilidad', 'La hoja «Más» no se cierra con la tecla Esc');
  await p.evaluate(() => document.querySelector('#masov')?.remove());
  await p.click('.mi-acc .pri'); await w(400); await p.keyboard.press('Escape'); await w(300);
  if (await p.evaluate(() => !!document.querySelector('#mihoja'))) H('BAJA', 'Accesibilidad', 'La hoja «Reportar novedad» no se cierra con Esc ni devuelve el foco');
  await p.evaluate(() => document.querySelector('#mihoja')?.remove());
  await p.close();
}

/* ============ 5. RESIZE / ORIENTACIÓN ============ */
console.log('\n== 5. Cambio de tamaño y orientación');
{
  const p = await nueva(390);
  await p.goto(DEV + '?demo#panel', { waitUntil: 'domcontentloaded' }).catch(() => {}); await w(8000);
  await p.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 }); await w(1500);
  const enEscritorio = await p.evaluate(() => ({ mi: !!document.querySelector('.mi'), rl: getComputedStyle(document.querySelector('#rail .rl-m') ?? document.body).display, side: document.querySelector('#rail')?.getBoundingClientRect().width }));
  console.log('  de móvil a 1280px →', JSON.stringify(enEscritorio));
  if (enEscritorio.mi) H('MEDIA', 'Responsive', 'Al ensanchar la ventana (≥721px) el inicio móvil (.mi) sigue mostrándose hasta recargar: se decide solo al renderizar');
  await p.screenshot({ path: `${OUT}/resize_1280.png` });
  await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await w(1500);
  const horiz = await p.evaluate(() => { const r = document.getElementById('rail').getBoundingClientRect(); return { rail: `${Math.round(r.left)}-${Math.round(r.right)}x${Math.round(r.top)}-${Math.round(r.bottom)}`, doc: document.documentElement.scrollWidth }; });
  console.log('  horizontal 844x390 →', JSON.stringify(horiz));
  await p.screenshot({ path: `${OUT}/resize_horizontal.png` });
  await p.close();
}
await b.close();
console.log('\n===== RESUMEN QA =====');
for (const sev of ['CRÍTICA', 'ALTA', 'MEDIA', 'BAJA']) { const l = hallazgos.filter((h) => h.sev === sev); if (l.length) { console.log(`${sev} (${l.length})`); l.forEach((h) => console.log('  - ' + h.area + ': ' + h.txt)); } }
if (!hallazgos.length) console.log('Sin hallazgos.');
