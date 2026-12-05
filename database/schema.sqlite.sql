-- Esquema equivalente para SQLite. SOLO se usa en las pruebas automáticas
-- (npm test) para poder probar las consultas sin un SQL Server.
-- El sistema real usa database/schema.sql (SQL Server).

CREATE TABLE Usuario (
    id_usuario INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    rol TEXT NOT NULL CHECK (rol IN ('Administrador', 'Cliente')),
    activo INTEGER NOT NULL DEFAULT 1,
    debe_cambiar_password INTEGER NOT NULL DEFAULT 0,
    intentos_fallidos INTEGER NOT NULL DEFAULT 0,
    bloqueado_hasta TEXT NULL,
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE Cliente (
    id_cliente INTEGER PRIMARY KEY AUTOINCREMENT,
    id_usuario INTEGER NOT NULL UNIQUE REFERENCES Usuario(id_usuario),
    nombre TEXT NOT NULL,
    apellidos TEXT NOT NULL,
    telefono TEXT NULL,
    notas TEXT NULL,
    fecha_registro TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE Categoria (
    id_categoria INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE COLLATE NOCASE,
    descripcion TEXT NULL,
    activa INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE Sesion (
    id_sesion INTEGER PRIMARY KEY AUTOINCREMENT,
    id_cliente INTEGER NOT NULL REFERENCES Cliente(id_cliente),
    id_categoria INTEGER NOT NULL REFERENCES Categoria(id_categoria),
    fecha_hora_inicio TEXT NOT NULL,
    duracion_min INTEGER NOT NULL CHECK (duracion_min BETWEEN 15 AND 720),
    lugar TEXT NULL,
    estado TEXT NOT NULL DEFAULT 'Programada' CHECK (estado IN ('Programada', 'Realizada', 'Cancelada')),
    precio_total REAL NOT NULL CHECK (precio_total >= 0),
    notas TEXT NULL,
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE Pago (
    id_pago INTEGER PRIMARY KEY AUTOINCREMENT,
    id_sesion INTEGER NOT NULL REFERENCES Sesion(id_sesion),
    monto REAL NOT NULL CHECK (monto > 0),
    fecha_pago TEXT NOT NULL,
    metodo TEXT NOT NULL CHECK (metodo IN ('Efectivo', 'Transferencia', 'Tarjeta', 'Otro')),
    referencia TEXT NULL
);
CREATE TABLE FotoSesion (
    id_foto_sesion INTEGER PRIMARY KEY AUTOINCREMENT,
    id_sesion INTEGER NOT NULL REFERENCES Sesion(id_sesion),
    nombre_original TEXT NOT NULL,
    ruta_archivo TEXT NOT NULL UNIQUE,
    ruta_miniatura TEXT NOT NULL,
    tamano_bytes INTEGER NOT NULL,
    fecha_subida TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE FotoPortafolio (
    id_foto_portafolio INTEGER PRIMARY KEY AUTOINCREMENT,
    id_categoria INTEGER NOT NULL REFERENCES Categoria(id_categoria),
    titulo TEXT NOT NULL,
    descripcion TEXT NULL,
    ruta_archivo TEXT NOT NULL UNIQUE,
    ruta_miniatura TEXT NOT NULL,
    visible INTEGER NOT NULL DEFAULT 1,
    destacada INTEGER NOT NULL DEFAULT 0,
    orden INTEGER NOT NULL DEFAULT 0,
    fecha_subida TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (destacada = 0 OR visible = 1)
);
CREATE VIEW vw_SesionPago AS
SELECT
    s.id_sesion AS id_sesion,
    s.precio_total AS precio_total,
    CAST(COALESCE(SUM(p.monto), 0) AS REAL) AS total_pagado,
    CAST(s.precio_total - COALESCE(SUM(p.monto), 0) AS REAL) AS saldo,
    CASE
        WHEN COALESCE(SUM(p.monto), 0) = 0 THEN 'Pendiente'
        WHEN COALESCE(SUM(p.monto), 0) < s.precio_total THEN 'Parcial'
        ELSE 'Pagado'
    END AS estado_pago
FROM Sesion s
LEFT JOIN Pago p ON p.id_sesion = s.id_sesion
GROUP BY s.id_sesion, s.precio_total;
