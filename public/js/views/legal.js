// Páginas de privacidad y términos de uso.
import { html } from '../util.js';

export function renderLegal(app, cual) {
  const priv = html`
    <h3>Qué datos guardamos</h3>
    <p>Para darte acceso a tu área privada guardamos tu nombre, apellidos, correo y, si querés, tu teléfono. También guardamos las sesiones que acordamos, los pagos registrados y las fotos que te entrega Felix.</p>
    <h3>Para qué los usamos</h3>
    <ul><li>Agendar y gestionar tus sesiones fotográficas.</li><li>Entregarte tus fotos en una galería privada.</li><li>Mostrarte el estado de tus pagos.</li></ul>
    <p>No vendemos ni compartimos tus datos con terceros.</p>
    <h3>Cómo los protegemos</h3>
    <ul><li>Tu contraseña se guarda cifrada (nadie, ni el administrador, puede verla).</li><li>La sesión se cierra sola a las 2 horas.</li><li>Tus fotos privadas solo las ves vos y el fotógrafo: no hay enlaces públicos a ellas.</li><li>La conexión usa HTTPS cuando el sitio está publicado.</li></ul>
    <h3>Tus derechos</h3>
    <p>Podés pedir que corrijamos o eliminemos tus datos escribiéndole a Felix por WhatsApp o Instagram, según la Ley N.° 8968 de Protección de la Persona frente al tratamiento de sus datos personales (Costa Rica).</p>
    <p class="tip">Texto base del proyecto. Antes de operar comercialmente conviene revisarlo con asesoría legal.</p>`;
  const term = html`
    <h3>Derechos de autor</h3>
    <p>Todas las fotografías de este sitio son obra de Felix Hernández y están protegidas por derechos de autor. No se pueden copiar, descargar, modificar ni usar con fines comerciales sin su autorización por escrito.</p>
    <h3>Tus fotos de sesión</h3>
    <p>Las fotos que recibís en tu galería privada son para uso personal (redes sociales, impresión para vos). Para usos comerciales o publicitarios, pedí autorización a Felix. Felix puede mostrar fotos de tu sesión en su portafolio solo con tu consentimiento.</p>
    <h3>Cuentas</h3>
    <p>Tu cuenta es personal. Cuidá tu contraseña. Después de varios intentos fallidos la cuenta se bloquea unos minutos para protegerte.</p>
    <h3>Pagos y cancelaciones</h3>
    <p>Los pagos se coordinan directamente con Felix y se registran en el sistema, donde podés ver tu saldo. Las condiciones de cada sesión (precio, fecha, lugar) se acuerdan antes de agendarla.</p>
    <p class="tip">Texto base del proyecto. Antes de operar comercialmente conviene revisarlo con asesoría legal.</p>`;
  app.innerHTML = html`<main><div class="wrap g-head"><a class="back" href="#/">← Inicio</a>
    <div class="eyebrow">Información legal</div><h2>${cual === 'privacidad' ? 'Política de privacidad' : 'Términos de uso'}</h2></div>
    <div class="wrap"><div class="legal">${cual === 'privacidad' ? priv : term}</div></div></main>`.toString();
}
