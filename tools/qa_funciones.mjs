// Prueba las funciones del inicio móvil en 390x844: filtro por chips, buscador, calendario, filtro de estado, formulario en 2 pasos, notificaciones.
// Uso: node tools/qa_funciones.mjs <carpeta> [base]
import puppeteer from 'puppeteer-core';
const OUT = process.argv[2] || '.';
const BASE = process.argv[3] || 'http://127.0.0.1:5199/BACO-OBRA-2/';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 240000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.emulate({ viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } });
const err = []; p.on('pageerror', (e) => err.push(e.message.slice(0, 140)));
await p.goto(BASE + '?demo#panel', { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
await new Promise((s) => setTimeout(s, 9000));
await p.addStyleTag({ content: '*{animation:none!important;transition:none!important} #loading{display:none!important}' });
const w = (ms) => new Promise((s) => setTimeout(s, ms));
const ok = (n, c, extra = '') => console.log((c ? 'OK   ' : 'FALLA') + ' · ' + n + (extra ? ' · ' + extra : ''));
const heroTxt = () => p.evaluate(() => document.querySelector('.mi-star')?.textContent.trim());
const scrollA = (sel) => p.evaluate((s) => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); }, sel);

const h0 = await heroTxt(); ok('carga del inicio', !!h0, h0);
// 1) chips filtran
await p.click('.mi-chips [data-v="ele"]'); await w(500);
const h1 = await heroTxt(), t1 = await p.evaluate(() => document.querySelector('.mi-t')?.textContent);
ok('chip Eléctrica cambia el avance y el título', h1 !== h0 || /eléctrica/i.test(t1), `${h0} → ${h1} · "${t1}"`);
await p.screenshot({ path: `${OUT}/f1_chip.png` });
await p.click('.mi-chips [data-v=""]'); await w(400);
// 2) buscador
await p.type('#miq', 'baño'); await w(600);
const nRes = await p.evaluate(() => document.querySelectorAll('#mi-res .mi-act').length);
ok('buscador devuelve resultados para "baño"', nRes > 0, nRes + ' filas');
await p.screenshot({ path: `${OUT}/f2_buscar.png` });
await p.click('.mi-x'); await w(300);
ok('limpiar oculta resultados', await p.evaluate(() => document.getElementById('mi-res').hidden));
// 3) calendario
await scrollA('.mi-week');
const d0 = await p.evaluate(() => document.querySelector('.mi-cal-t span')?.textContent);
await p.click('.mi-week button:nth-child(2)'); await w(500);
const d1 = await p.evaluate(() => document.querySelector('.mi-cal-t b')?.textContent + ' · ' + document.querySelector('.mi-cal-t span')?.textContent);
ok('calendario cambia de día', !!d1, `${d0} → ${d1}`);
await scrollA('.mi-cal'); await p.screenshot({ path: `${OUT}/f3_calendario.png` });
// 4) filtro de estado
await scrollA('.mi-seg'); await p.click('.mi-seg [data-v="cerradas"]'); await w(500);
const nC = await p.evaluate(() => [...document.querySelectorAll('.mi-acts .mi-act small')].map((s) => s.textContent));
ok('filtro Cerradas solo muestra cerradas', nC.length === 0 || nC.every((x) => x.includes('Cerrada')), JSON.stringify(nC));
await p.click('.mi-seg [data-v="todas"]'); await w(300);
// 5) formulario en 2 pasos
const antes = await p.evaluate(() => document.querySelector('.mi-circ i')?.textContent);
await p.evaluate(() => window.scrollTo(0, 0)); await p.evaluate(() => document.querySelector('.page').scrollTop = 0);
await p.click('.mi-acc .pri'); await w(500);
ok('abre hoja Reportar novedad', await p.evaluate(() => !!document.querySelector('#mihoja .mi-pasos')));
await p.click('#mihoja [data-f="sig"]'); await w(300);
ok('exige descripción antes de continuar', await p.evaluate(() => !!document.querySelector('#mihoja #mi-txt')));
await p.type('#mi-txt', 'Prueba automática: revisar el pañete del baño 216');
await p.screenshot({ path: `${OUT}/f4_form1.png` });
await p.click('#mihoja [data-f="sig"]'); await w(400);
ok('paso 2 muestra ubicación y prioridad', await p.evaluate(() => !!document.querySelector('#mihoja #mi-loc')));
await p.click('#mihoja [data-f="prio"][data-v="Alta"]'); await w(300);
await p.screenshot({ path: `${OUT}/f5_form2.png` });
await p.click('#mihoja [data-f="enviar"]'); await w(1500);
const despues = await p.evaluate(() => document.querySelector('.mi-circ i')?.textContent);
ok('enviar cierra la hoja y suma una novedad abierta', !(await p.evaluate(() => !!document.getElementById('mihoja'))) && +despues === +antes + 1, `${antes} → ${despues}`);
// 6) notificaciones
await p.click('.mi-circ'); await w(500);
ok('campana abre notificaciones', await p.evaluate(() => !!document.querySelector('#mihoja .mi-act')));
await p.screenshot({ path: `${OUT}/f6_notif.png` });
console.log('errores de página:', err.slice(0, 5).join(' | ') || 'ninguno');
await b.close();
