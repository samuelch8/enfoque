// Galería pública con filtro por categoría y visor de fotos.
import { $, $$, html, raw } from '../util.js';
import { loadConfig, loadPortafolio } from '../state.js';
import { openLightbox } from '../ui.js';

export async function renderGaleria(app, idCat) {
  const [cfg, todas] = await Promise.all([loadConfig(), loadPortafolio()]);
  const cats = cfg.categorias.filter((c) => todas.some((f) => f.idCategoria === c.id));
  const cat = idCat ? cats.find((c) => c.id === Number(idCat)) : null;
  const fotos = cat ? todas.filter((f) => f.idCategoria === cat.id) : todas;

  app.innerHTML = html`
<main id="galeria">
  <div class="wrap g-head">
    <a class="back" href="#/">← Inicio</a>
    <div class="eyebrow">${fotos.length} ${fotos.length === 1 ? 'foto' : 'fotos'}</div>
    <h2>${cat ? cat.nombre : 'Todo el portafolio'}</h2>
    <p>${cat ? (cat.descripcion || '') : 'Retrato, boudoir, fotografía conceptual y proyectos.'}</p>
    <div class="pills">
      <a class="pill ${cat ? '' : 'on'}" href="#/galeria">Todas</a>
      ${cats.map((c) => html`<a class="pill ${cat && cat.id === c.id ? 'on' : ''}" href="#/galeria/${c.id}">${c.nombre}</a>`)}
    </div>
  </div>
  <div class="wrap">
    ${fotos.length ? html`<div class="masonry" id="gpics">${fotos.map((f, i) => html`<button type="button" class="gi noselect" style="--r:.8" data-i="${i}" aria-label="Ampliar ${f.titulo}">
      <img class="ph" src="${f.miniatura}" alt="${f.titulo}" loading="lazy" decoding="async" draggable="false"><span class="cap">${f.titulo}</span></button>`)}</div>`
      : html`<div class="empty">Todavía no hay fotos en esta categoría.</div>`}
  </div>
  <div class="wrap g-end"><a class="cta fill" href="#/" data-scroll="contacto">Agenda tu sesión</a></div>
</main>`.toString();

  const items = fotos.map((f) => ({ src: f.imagen, caption: f.titulo }));
  $('#gpics', app)?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (b) openLightbox(items, Number(b.dataset.i), { protegida: true });
  });
}
