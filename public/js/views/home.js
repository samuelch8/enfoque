// Página de inicio (visitante): hero, cinta de fotos, categorías, destacadas, sobre mí y contacto.
import { $, $$, html, raw } from '../util.js';
import { state, loadConfig, loadPortafolio } from '../state.js';

const urlSegura = (u) => (/^https?:\/\//i.test(u) ? u : '#');

export async function renderHome(app) {
  const [cfg, fotos] = await Promise.all([loadConfig(), loadPortafolio()]);
  const destacadas = fotos.filter((f) => f.destacada);
  const hero = destacadas[0] || fotos[0];
  const palabras = 'Vos hacés magia, yo la capturo'.split(' ');
  const delay = (i) => 900 + i * 140;

  // cinta de fotos (se duplica el contenido para que el movimiento sea continuo)
  const mitad = Math.ceil(fotos.length / 2);
  const fila1 = fotos.slice(0, Math.min(mitad, 12));
  const fila2 = fotos.slice(mitad, mitad + 12);
  const cinta = (lista) => raw([...lista, ...lista].map((f) => html`<img class="ph noselect" src="${f.miniatura}" alt="" loading="lazy" decoding="async" draggable="false">`.toString()).join(''));

  const portada = (cat) => fotos.find((f) => f.idCategoria === cat.id);
  const cats = cfg.categorias.filter((c) => fotos.some((f) => f.idCategoria === c.id));
  const cuenta = (c) => fotos.filter((f) => f.idCategoria === c.id).length;

  app.innerHTML = html`
<main id="top">
  <div class="hero wrap">
    <div class="hero-copy">
      <div class="eyebrow fade" style="animation-delay:700ms">Fotógrafo de retrato · Costa Rica</div>
      <h1 aria-label="Vos hacés magia, yo la capturo">${raw(palabras.map((w, i) => `<span class="w" aria-hidden="true"><span style="animation-delay:${delay(i)}ms">${w}</span></span> `).join(''))}</h1>
      <p class="lead fade" style="animation-delay:1500ms">Retrato, boudoir y fotografía conceptual, con luz de color y mucha emoción. Cada sesión se construye con vos.</p>
      <div class="row fade" style="animation-delay:1700ms">
        <a class="cta fill" href="#/" data-scroll="contacto">Agenda tu sesión</a>
        <a class="cta" href="#/galeria">Ver portafolio</a>
      </div>
    </div>
    <div class="arch" id="arch">
      ${hero ? html`<img class="ph noselect" src="${hero.imagen}" alt="Fotografía destacada de Felix Hernández" draggable="false" fetchpriority="high">` : html`<div class="ph" style="position:absolute;inset:-4%;--h1:185;--h2:320;--sx:56%"></div>`}
      <div class="glow" id="glow"></div>
      <div class="tag">© Felix Hernández Fotografía</div>
    </div>
  </div>

  ${fotos.length ? html`<div class="strip" aria-hidden="true"><div class="track">${cinta(fila1)}</div>${fila2.length ? html`<div class="track rev">${cinta(fila2)}</div>` : ''}</div>` : ''}

  <section class="wrap" id="portafolio" style="padding-top:20px">
    <div class="sec-head">
      <h2>Portafolio por <span class="grad">categoría</span></h2>
      <span class="eyebrow">Pasá el mouse o tocá, y entrá a ver las fotos</span>
    </div>
    ${cats.length ? html`<div class="panels" id="panels">${cats.map((c, i) => {
      const p = portada(c);
      return html`<div class="pn ${i === 0 ? 'on' : ''}" tabindex="0" role="link" aria-label="Ver ${c.nombre}" data-cat="${c.id}">
        <img class="ph noselect" src="${p.imagen}" alt="" loading="lazy" draggable="false">
        <div class="lab"><div class="nm">${c.nombre}</div><div class="ct">${cuenta(c)} fotos</div></div>
        <div class="go" aria-hidden="true">→</div></div>`;
    })}</div>` : html`<div class="empty">Pronto vas a ver acá el trabajo de Félix.</div>`}
  </section>

  ${destacadas.length ? html`<section class="wrap" id="destacadas" style="padding-top:0">
    <div class="sec-head"><h2>Fotos <span class="grad">destacadas</span></h2><span class="eyebrow">Una selección del trabajo reciente</span></div>
    <div class="grid" id="grid">${destacadas.map((f, i) => html`<a class="item noselect" href="#/galeria/${f.idCategoria}" data-dest="${i}" aria-label="${f.categoria}">
      <img class="ph" src="${f.miniatura}" alt="${f.titulo}" loading="lazy" draggable="false"><figcaption>${f.categoria}</figcaption></a>`)}</div>
    <div class="row" style="margin-top:32px;justify-content:center"><a class="cta fill" href="#/galeria">Ver portafolio completo</a></div>
  </section>` : ''}

  <section class="wrap" id="sobre-mi">
    <div class="two">
      <div class="portrait ph" style="--h1:185;--h2:285;--sx:48%;overflow:hidden">${hero ? html`<img class="ph noselect" src="${(destacadas[1] || hero).imagen}" alt="" loading="lazy" draggable="false" style="position:absolute;inset:0">` : ''}</div>
      <div>
        <div class="eyebrow">Sobre mí</div>
        <h2 style="margin:14px 0 22px">Vos hacés magia,<br><span class="grad">yo la capturo.</span></h2>
        <p>Me enfoco en el retrato: imágenes artísticas y expresivas donde la luz y el color cuentan quién sos. Trabajo retrato, boudoir, fotografía conceptual y proyectos para campañas, danza y música.</p>
        <p>Después de la sesión entrás con tu cuenta, ves tus fotos, las descargás y revisás el estado de tu pago.</p>
      </div>
    </div>
    <div class="steps">
      <div><b>Escribime</b><span>Contame la idea por WhatsApp.</span></div>
      <div><b>Sesión</b><span>Fecha, lugar y estilo acordados.</span></div>
      <div><b>Edición</b><span>Selección y color de las mejores fotos.</span></div>
      <div><b>Entrega</b><span>Tus fotos en tu galería privada.</span></div>
    </div>
  </section>

  <section class="contact" id="contacto">
    <div class="eyebrow">Contacto</div>
    <h2 style="margin-top:14px">Agenda tu<br><span class="grad">sesión</span></h2>
    <div class="links">
      <a class="cta fill" href="${urlSegura(cfg.contacto.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>
      <a class="cta" href="${urlSegura(cfg.contacto.instagram)}" target="_blank" rel="noopener">@felohernandez_fotografia</a>
    </div>
  </section>
</main>`.toString();

  // Efecto de luz que sigue al mouse sobre la foto del hero
  const arch = $('#arch');
  arch.addEventListener('pointermove', (e) => {
    const r = arch.getBoundingClientRect();
    arch.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
    arch.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
  });

  // Paneles de categoría: se expande con mouse/teclado; el panel abierto lleva a la galería
  const panels = $$('.pn', app);
  const abrir = (p) => panels.forEach((x) => x.classList.toggle('on', x === p));
  panels.forEach((p) => {
    p.addEventListener('mouseenter', () => { if (matchMedia('(hover:hover)').matches) abrir(p); });
    p.addEventListener('focus', () => abrir(p));
    p.addEventListener('click', () => { if (p.classList.contains('on')) location.hash = `#/galeria/${p.dataset.cat}`; else abrir(p); });
    p.addEventListener('keydown', (e) => { if (e.key === 'Enter') location.hash = `#/galeria/${p.dataset.cat}`; });
  });
}
