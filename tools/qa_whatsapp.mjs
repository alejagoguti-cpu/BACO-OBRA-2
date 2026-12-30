// Prueba el flujo WhatsApp → novedades/pedidos → bandeja (modo simulación) en celular. Uso: node tools/qa_whatsapp.mjs <carpeta> [base]
import puppeteer from 'puppeteer-core';
const OUT = process.argv[2] || '.';
const BASE = process.argv[3] || 'http://127.0.0.1:5199/BACO-OBRA-2/';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 240000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.emulate({ viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } });
const err = []; p.on('pageerror', (e) => err.push(e.message.slice(0, 140)));
const w = (ms) => new Promise((s) => setTimeout(s, ms));
const ok = (n, c, extra = '') => console.log((c ? 'OK   ' : 'FALLA') + ' · ' + n + (extra ? ' · ' + extra : ''));
await p.goto(BASE + '?demo#bandeja', { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
await w(9000);
await p.evaluate(() => localStorage.removeItem('baco-obra-pedidos-v1'));
await p.reload({ waitUntil: 'domcontentloaded' }); await w(8000);
await p.addStyleTag({ content: '*{animation:none!important;transition:none!important} #loading{display:none!important}' });
const cuenta = () => p.evaluate(() => ({ ent: document.querySelectorAll('.bd-ent').length, k: [...document.querySelectorAll('.bd-ks3 .bd-k b')].map((x) => x.textContent) }));
const c0 = await cuenta(); ok('bandeja carga con datos', c0.ent >= 3, JSON.stringify(c0));
const enviar = async (txt) => { await p.evaluate(() => { document.getElementById('bdTxt').value = ''; }); await p.type('#bdTxt', txt); await p.click('.bd-send'); await w(700); return p.evaluate(() => document.querySelector('.bd-res')?.textContent ?? ''); };
let r = await enviar('Necesito 12 bultos de cemento para la hab 220, urgente');
ok('mensaje de pedido → pedido registrado', /📦/.test(r) && /P-0004/.test(r) && /cemento/i.test(r), r);
r = await enviar('Hab 219: la tubería sanitaria choca con la viga');
ok('mensaje de problema → novedad registrada', /✅/.test(r) && /N-/.test(r), r);
r = await enviar('Buenos días a todos');
ok('mensaje sin sentido → queda en revisión', /❔/.test(r), r);
const c1 = await cuenta(); ok('la bandeja sumó las 3 entradas', c1.ent >= c0.ent + 3 - 0, `${c0.ent} → ${c1.ent}`);
const canales = await p.evaluate(() => [...document.querySelectorAll('.bd-ent .bd-can')].slice(0, 4).map((x) => x.textContent.trim()));
ok('muestra el canal de origen (WhatsApp)', canales.some((x) => /WhatsApp/.test(x)), canales.join(' | '));
await p.screenshot({ path: `${OUT}/w_bandeja.png` });
// inventario: el pedido nuevo aparece y se puede aprobar
await p.goto(BASE + '?demo#inventario', { waitUntil: 'domcontentloaded' }).catch(() => {}); await w(2500);
const hay = await p.evaluate(() => [...document.querySelectorAll('.bd-item h3')].some((h) => /cemento/i.test(h.textContent) && /12/.test(h.textContent)));
ok('el pedido de WhatsApp aparece en Inventario', hay);
const antes = await p.evaluate(() => document.querySelectorAll('.bd-k')[1]?.querySelector('b')?.textContent);
await p.evaluate(() => document.querySelector('.bd-item .bd-btn.pri')?.click()); await w(700);
const desp = await p.evaluate(() => document.querySelectorAll('.bd-k')[1]?.querySelector('b')?.textContent);
ok('aprobar mueve el pedido de estado', antes !== desp, `aprobados ${antes} → ${desp}`);
// formulario manual (celular)
await p.click('[data-pd="nuevo"]'); await w(400);
await p.type('#pd-item', 'Cinta doble faz'); await p.type('#pd-cant', '4'); await p.type('#pd-hab', '215');
await p.click('#mihoja [data-f="ok"]'); await w(900);
ok('formulario manual crea pedido', await p.evaluate(() => [...document.querySelectorAll('.bd-item h3')].some((h) => /cinta doble faz/i.test(h.textContent))));
await p.screenshot({ path: `${OUT}/w_inventario.png` });
// inicio móvil: bloque «Entra por WhatsApp»
await p.goto(BASE + '?demo#panel', { waitUntil: 'domcontentloaded' }).catch(() => {}); await w(3500);
ok('inicio móvil muestra «Entra por WhatsApp»', await p.evaluate(() => !!document.querySelector('.mi-in .mi-in-k')));
console.log('errores de página:', err.slice(0, 5).join(' | ') || 'ninguno');
await b.close();
