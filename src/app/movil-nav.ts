/* Navegación móvil: píldora de 5 botones (Inicio, Modelo BIM, Novedades, Avance, Más) y hoja "Más" con el resto de secciones. */
import { esc, ic } from './ui';

export interface ItemMas { href?: string; act?: string; label: string; sub: string; icon: string }

export function cerrarMas(): void { document.getElementById('masov')?.remove(); }

export function abrirMas(items: ItemMas[]): void {
  cerrarMas();
  const ov = document.createElement('div');
  ov.id = 'masov'; ov.className = 'mas-ov';
  ov.innerHTML = `<div class="mas-sheet" role="dialog" aria-modal="true" aria-label="Más secciones"><span class="mas-grip"></span><h2>Más secciones</h2>
    <div class="mas-grid">${items.map((i) => {
      const inner = `<span class="mas-i">${ic(i.icon, 1.8)}</span><span class="mas-t"><b>${esc(i.label)}</b><small>${esc(i.sub)}</small></span>`;
      return i.href ? `<a class="mas-it" href="${i.href}">${inner}</a>` : `<button class="mas-it" data-act="${i.act}">${inner}</button>`;
    }).join('')}</div></div>`;
  // cerrar al tocar fuera o al elegir una sección (el clic sigue su curso normal)
  ov.addEventListener('click', (e) => { const t = e.target as HTMLElement; if (t === ov || t.closest('.mas-it')) setTimeout(cerrarMas, 0); });
  document.body.appendChild(ov);
}
addEventListener('hashchange', cerrarMas);
