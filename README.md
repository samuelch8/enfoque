# Felix Hernández Fotografía — sistema web (proyecto "Enfoque")

Sistema web para el estudio del fotógrafo Felix Hernández, con tres niveles de acceso:

| Nivel | Qué puede hacer |
|---|---|
| **Visitante** (sin cuenta) | Ver el portafolio por categorías (Retrato, Boudoir, Fotografía conceptual, Proyectos), el visor de fotos y los datos de contacto. |
| **Cliente** | Entrar con su cuenta, cambiar su contraseña, ver SUS sesiones, el estado de SUS pagos y descargar SUS fotos (una por una o todas en .zip). |
| **Administrador** (Felix) | Panel con totales, clientes, categorías, agenda de sesiones, pagos, subida de fotos privadas y administración del portafolio público. |

**Tecnología:** Node.js + Express (servidor), SQL Server (base de datos), HTML/CSS/JavaScript puro (navegador).

---

## 1. Requisitos (en tu PC)

- **Node.js 20.6 o superior** (tú tienes la v24). Compruébalo: `node -v`
- **SQL Server** (Express sirve) y **SSMS** para ver la base de datos.
- Este proyecto en una carpeta, por ejemplo `C:\Users\chava\source\repos\Nueva carpeta`.

## 2. Preparar SQL Server (una sola vez)

El SQL Server Express viene con TCP/IP apagado y solo con acceso de Windows. Hay que cambiar tres cosas:

1. **Habilitar TCP/IP y fijar el puerto 1433**
   - Abre *SQL Server Configuration Manager* → *SQL Server Network Configuration* → *Protocols for SQLEXPRESS*.
   - Clic derecho en **TCP/IP** → *Enable*.
   - Doble clic en **TCP/IP** → pestaña *IP Addresses* → baja hasta **IPAll**: deja *TCP Dynamic Ports* **vacío** y escribe `1433` en *TCP Port*. Aceptar.
2. **Permitir usuario y contraseña de SQL Server**
   - En SSMS: clic derecho en el servidor → *Properties* → *Security* → **SQL Server and Windows Authentication mode**.
   - Seguridad → Logins → `sa` → Properties: ponle una contraseña y en *Status* marca *Enabled*.
3. **Reiniciar el servicio**: Configuration Manager → *SQL Server Services* → clic derecho en *SQL Server (SQLEXPRESS)* → *Restart*.

## 3. Instalar y arrancar el proyecto

Abre una terminal **dentro de la carpeta del proyecto** (en el Explorador: clic en la barra de direcciones, escribe `cmd` y Enter) y ejecuta, uno por uno:

```bat
npm install
```
Descarga las librerías (necesita internet; tarda un par de minutos).

Abre el archivo **`.env`** con el Bloc de notas y escribe tu contraseña de `sa` en `DB_PASSWORD=`. Si no existe, copia `.env.example` y renómbralo a `.env`. Lo demás ya viene listo.

```bat
npm run setup-db
npm run seed
npm run import:fotos
npm start
```

- `setup-db` crea la base de datos `EnfoqueDB` y las tablas.
- `seed` crea al administrador y las 4 categorías.
- `import:fotos` carga las 75 fotos de Felix (carpeta `fotos-felix`) y genera sus miniaturas.
- `start` enciende el servidor. Abre **http://localhost:3000** en el navegador.

Para detener el servidor: `Ctrl + C`.

**Administrador inicial:** correo y contraseña de las líneas `ADMIN_EMAIL` y `ADMIN_PASSWORD` del `.env` (por defecto `felix@felixhernandez.com` / `Cambiame123`). Al entrar por primera vez el sistema obliga a cambiar la contraseña.

**Datos de demostración (opcional, para practicar la exposición):** `npm run seed:demo` crea el cliente `cliente@demo.com` / `Demo12345` con una sesión realizada (con 3 fotos), un pago completo y una sesión futura.

**Pruebas:**
- `npm test` — 33 pruebas automáticas de las reglas de negocio (no necesitan SQL Server).
- `npm run smoke` — con el servidor encendido en otra ventana, revisa por HTTP lo esencial (cabeceras de seguridad, 401/403, que las fotos privadas no sean públicas).

## 4. Problemas frecuentes

| Mensaje | Causa y solución |
|---|---|
| `Failed to connect to localhost:1433 ... ECONNREFUSED` | TCP/IP apagado o puerto distinto. Repite el paso 2 y reinicia el servicio. |
| `Login failed for user 'sa'` | Contraseña mal escrita en `.env`, o falta activar el modo mixto / habilitar `sa` (paso 2). |
| `Could not connect (sequence)` / `Failed to lookup instance` | Usaste `DB_INSTANCE=SQLEXPRESS` sin el servicio *SQL Server Browser*. Deja `DB_INSTANCE=` vacío y usa `DB_PORT=1433`. |
| `Cannot open database "EnfoqueDB"` | Falta correr `npm run setup-db`. |
| `'node' no se reconoce` | Reinstala Node.js y abre una terminal nueva. |
| `Port 3000 is already in use` | Cambia `PORT=3001` en `.env`. |
| Entro con el administrador y vuelve a pedir login | No uses `NODE_ENV=production` sin HTTPS: la cookie segura no viaja por `http://`. |
| Cuenta bloqueada | Son 5 intentos fallidos → 15 minutos. Para un cliente, el administrador genera otra contraseña temporal (también desbloquea). |

## 5. Estructura del proyecto

```
src/
  server.js          arranque (npm start)
  app.js             Express: seguridad (helmet, CSP), rutas y archivos
  middleware.js      sesión por cookie, roles, errores
  routes/            public.js · auth.js · admin.js · cliente.js
  services/          LAS REGLAS DE NEGOCIO (auth, clientes, sesiones, pagos, fotos, portafolio, panel)
  repositories/      único lugar que escribe SQL
  db/                mssql.js (SQL Server) · sqlite.js (solo pruebas)
  storage.js         guarda imágenes y miniaturas
  util/              validadores, errores, fechas, seguridad
database/schema.sql  tablas y vista de SQL Server
public/              la web (index.html, css/, js/)
scripts/             setup-db · seed · importar-fotos · smoke
tests/               pruebas automáticas
fotos-felix/         fotos de origen, una carpeta por categoría
storage/             (se crea sola) fotos del portafolio y fotos privadas de sesiones
```

## 6. Seguridad incluida

- Contraseñas con **bcrypt** (nunca en texto plano). Bloqueo de 15 min tras 5 intentos fallidos. Mensaje genérico "Correo o contraseña incorrectos".
- Sesión con **JWT en cookie httpOnly + SameSite=Strict** (2 horas). El JavaScript de la página no puede leer el token.
- Consultas SQL **parametrizadas** (anti inyección SQL). Todo texto mostrado se **escapa** (anti XSS) y hay **CSP** (solo scripts propios).
- Validación de todos los datos **en el servidor**. Límite de peticiones por IP.
- Fotos privadas **fuera de carpetas públicas**: solo se sirven por endpoints que comprueban que la foto es del cliente (403 si no).
- Subida de imágenes: se verifica que sea imagen real (no solo la extensión), máx. 10 MB, 30 por envío, nombre generado por el servidor.
- Portafolio: se conserva el archivo original y una miniatura (RN-13). Las fotos del portafolio son públicas; las de sesiones son privadas.

## 7. Publicarlo en internet (cuando se quiera)

Para la exposición alcanza con correrlo en tu PC. Para que cualquiera lo vea las 24 horas hace falta un servidor:
- **Rápido y temporal:** un túnel (por ejemplo Cloudflare Tunnel o ngrok) que expone tu `localhost:3000` con HTTPS mientras tu PC esté encendida.
- **Definitivo:** un servidor (VPS Windows/Linux o Azure) con Node.js y SQL Server (o Azure SQL), un dominio y HTTPS. En ese caso: `NODE_ENV=production`, `TRUST_PROXY=1` detrás del proxy inverso y un `JWT_SECRET` largo y propio.

Respalda siempre la base de datos y la carpeta `storage/`.
