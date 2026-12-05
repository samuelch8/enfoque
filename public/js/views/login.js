// Inicio de sesión y cambio obligatorio de contraseña temporal.
import { $, html, formData, toast } from '../util.js';
import { api } from '../api.js';
import { state, loadSession } from '../state.js';
import { onSubmit } from '../ui.js';

const destino = (u) => (u.rol === 'Administrador' ? '#/admin' : '#/cliente');

export function renderLogin(app) {
  app.innerHTML = html`<main><div class="wrap login-wrap"><div class="login-grid">
    <div class="login-art ph" aria-hidden="true"></div>
    <div class="login-card">
      <div class="eyebrow">Área privada</div>
      <h2>Acceso <span class="grad">clientes</span></h2>
      <p class="muted">Entrá para ver tus sesiones, descargar tus fotos y revisar el estado de tu pago. Felix también entra por acá a su panel.</p>
      <form id="lf" novalidate>
        <label for="email">Correo</label>
        <input id="email" name="email" type="email" autocomplete="email" placeholder="tucorreo@ejemplo.com" required>
        <label for="password">Contraseña</label>
        <input id="password" name="password" type="password" autocomplete="current-password" placeholder="••••••••" required>
        <p class="err" role="alert" hidden></p>
        <button class="cta fill" type="submit">Entrar</button>
      </form>
      <p class="note">Las cuentas las crea Felix después de tu sesión. Si todavía no tenés una, escribile por WhatsApp.</p>
    </div></div></div></main>`.toString();

  onSubmit($('#lf', app), async () => {
    const d = formData($('#lf', app));
    const r = await api.post('/api/auth/login', { email: d.email, password: d.password });
    state.user = r.user;
    if (r.user.debeCambiarPassword) { sessionStorageSafe(d.password); location.hash = '#/cambiar-clave'; return; }
    location.hash = destino(r.user);
    toast(`Hola, ${r.user.nombre.split(' ')[0]}`);
  });
}

// La contraseña temporal solo se guarda en memoria de la pestaña un instante, para no pedirla dos veces. No usa localStorage.
let temp = '';
function sessionStorageSafe(p) { temp = p; }

export function renderCambiarClave(app) {
  const u = state.user;
  const forzado = u.debeCambiarPassword;
  app.innerHTML = html`<main><div class="wrap login-wrap"><div class="login-grid">
    <div class="login-art ph" aria-hidden="true"></div>
    <div class="login-card">
      <div class="eyebrow">${forzado ? 'Primer ingreso' : 'Mi cuenta'}</div>
      <h2>${forzado ? 'Elegí tu' : 'Cambiar'} <span class="grad">contraseña</span></h2>
      <p class="muted">${forzado ? 'La contraseña temporal sirve solo para entrar por primera vez. ' : ''}La nueva debe tener al menos 8 caracteres, con al menos una letra y un número, y ser distinta de la actual.</p>
      <form id="nf" novalidate>
        <label for="actual">Contraseña actual</label>
        <input id="actual" name="actual" type="password" autocomplete="current-password" value="${temp}" required>
        <label for="nueva">Contraseña nueva</label>
        <input id="nueva" name="nueva" type="password" autocomplete="new-password" required>
        <label for="repetir">Repetila</label>
        <input id="repetir" name="repetir" type="password" autocomplete="new-password" required>
        <p class="err" role="alert" hidden></p>
        <button class="cta fill" type="submit">Guardar y continuar</button>
      </form>
    </div></div></div></main>`.toString();

  onSubmit($('#nf', app), async () => {
    const d = formData($('#nf', app));
    if (d.nueva !== d.repetir) { const e = new Error('Las dos contraseñas nuevas no coinciden.'); e.campo = 'repetir'; throw e; }
    await api.post('/api/auth/password', { actual: d.actual, nueva: d.nueva });
    temp = '';
    await loadSession();
    toast('Contraseña actualizada.');
    location.hash = destino(state.user);
  });
}
