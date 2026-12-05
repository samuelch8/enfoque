/* ============================================================
   Enfoque - Esquema de base de datos para SQL Server
   Basado en el modelo entidad-relación aprobado (7 tablas + 1 vista).
   Se puede ejecutar varias veces: solo crea lo que no existe.
   Las líneas "GO" separan lotes (las entiende SSMS y scripts/setup-db.js).
   ============================================================ */

IF OBJECT_ID(N'dbo.Usuario', N'U') IS NULL
CREATE TABLE dbo.Usuario (
    id_usuario            INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Usuario PRIMARY KEY,
    email                 NVARCHAR(120) NOT NULL CONSTRAINT UQ_Usuario_email UNIQUE,
    password_hash         NVARCHAR(255) NOT NULL,
    rol                   NVARCHAR(15)  NOT NULL CONSTRAINT CK_Usuario_rol CHECK (rol IN (N'Administrador', N'Cliente')),
    activo                BIT NOT NULL CONSTRAINT DF_Usuario_activo DEFAULT 1,
    debe_cambiar_password BIT NOT NULL CONSTRAINT DF_Usuario_dcp DEFAULT 0,
    intentos_fallidos     TINYINT NOT NULL CONSTRAINT DF_Usuario_intentos DEFAULT 0,
    bloqueado_hasta       DATETIME2 NULL,
    fecha_creacion        DATETIME2 NOT NULL CONSTRAINT DF_Usuario_fecha DEFAULT SYSUTCDATETIME()
);
GO

IF OBJECT_ID(N'dbo.Cliente', N'U') IS NULL
CREATE TABLE dbo.Cliente (
    id_cliente     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Cliente PRIMARY KEY,
    id_usuario     INT NOT NULL CONSTRAINT UQ_Cliente_usuario UNIQUE
                       CONSTRAINT FK_Cliente_Usuario REFERENCES dbo.Usuario(id_usuario),
    nombre         NVARCHAR(60)  NOT NULL,
    apellidos      NVARCHAR(80)  NOT NULL,
    telefono       NVARCHAR(20)  NULL,
    notas          NVARCHAR(500) NULL,
    fecha_registro DATETIME2 NOT NULL CONSTRAINT DF_Cliente_fecha DEFAULT SYSUTCDATETIME()
);
GO

IF OBJECT_ID(N'dbo.Categoria', N'U') IS NULL
CREATE TABLE dbo.Categoria (
    id_categoria INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Categoria PRIMARY KEY,
    nombre       NVARCHAR(50)  NOT NULL CONSTRAINT UQ_Categoria_nombre UNIQUE,
    descripcion  NVARCHAR(200) NULL,
    activa       BIT NOT NULL CONSTRAINT DF_Categoria_activa DEFAULT 1
);
GO

IF OBJECT_ID(N'dbo.Sesion', N'U') IS NULL
CREATE TABLE dbo.Sesion (
    id_sesion         INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Sesion PRIMARY KEY,
    id_cliente        INT NOT NULL CONSTRAINT FK_Sesion_Cliente REFERENCES dbo.Cliente(id_cliente),
    id_categoria      INT NOT NULL CONSTRAINT FK_Sesion_Categoria REFERENCES dbo.Categoria(id_categoria),
    fecha_hora_inicio DATETIME2 NOT NULL,
    duracion_min      SMALLINT NOT NULL CONSTRAINT CK_Sesion_duracion CHECK (duracion_min BETWEEN 15 AND 720),
    lugar             NVARCHAR(150) NULL,
    estado            NVARCHAR(12) NOT NULL CONSTRAINT DF_Sesion_estado DEFAULT N'Programada'
                          CONSTRAINT CK_Sesion_estado CHECK (estado IN (N'Programada', N'Realizada', N'Cancelada')),
    precio_total      DECIMAL(10,2) NOT NULL CONSTRAINT CK_Sesion_precio CHECK (precio_total >= 0),
    notas             NVARCHAR(500) NULL,
    fecha_creacion    DATETIME2 NOT NULL CONSTRAINT DF_Sesion_fecha DEFAULT SYSUTCDATETIME()
);
GO

IF OBJECT_ID(N'dbo.Pago', N'U') IS NULL
CREATE TABLE dbo.Pago (
    id_pago    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Pago PRIMARY KEY,
    id_sesion  INT NOT NULL CONSTRAINT FK_Pago_Sesion REFERENCES dbo.Sesion(id_sesion),
    monto      DECIMAL(10,2) NOT NULL CONSTRAINT CK_Pago_monto CHECK (monto > 0),
    fecha_pago DATE NOT NULL,
    metodo     NVARCHAR(15) NOT NULL CONSTRAINT CK_Pago_metodo CHECK (metodo IN (N'Efectivo', N'Transferencia', N'Tarjeta', N'Otro')),
    referencia NVARCHAR(80) NULL
);
GO

IF OBJECT_ID(N'dbo.FotoSesion', N'U') IS NULL
CREATE TABLE dbo.FotoSesion (
    id_foto_sesion  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_FotoSesion PRIMARY KEY,
    id_sesion       INT NOT NULL CONSTRAINT FK_FotoSesion_Sesion REFERENCES dbo.Sesion(id_sesion),
    nombre_original NVARCHAR(150) NOT NULL,
    ruta_archivo    NVARCHAR(260) NOT NULL CONSTRAINT UQ_FotoSesion_ruta UNIQUE,
    ruta_miniatura  NVARCHAR(260) NOT NULL,
    tamano_bytes    INT NOT NULL,
    fecha_subida    DATETIME2 NOT NULL CONSTRAINT DF_FotoSesion_fecha DEFAULT SYSUTCDATETIME()
);
GO

IF OBJECT_ID(N'dbo.FotoPortafolio', N'U') IS NULL
CREATE TABLE dbo.FotoPortafolio (
    id_foto_portafolio INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_FotoPortafolio PRIMARY KEY,
    id_categoria       INT NOT NULL CONSTRAINT FK_FotoPortafolio_Categoria REFERENCES dbo.Categoria(id_categoria),
    titulo             NVARCHAR(100) NOT NULL,
    descripcion        NVARCHAR(300) NULL,
    ruta_archivo       NVARCHAR(260) NOT NULL CONSTRAINT UQ_FotoPortafolio_ruta UNIQUE,
    ruta_miniatura     NVARCHAR(260) NOT NULL,
    visible            BIT NOT NULL CONSTRAINT DF_FotoPortafolio_visible DEFAULT 1,
    destacada          BIT NOT NULL CONSTRAINT DF_FotoPortafolio_destacada DEFAULT 0,
    orden              INT NOT NULL CONSTRAINT DF_FotoPortafolio_orden DEFAULT 0,
    fecha_subida       DATETIME2 NOT NULL CONSTRAINT DF_FotoPortafolio_fecha DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_FotoPortafolio_destacada CHECK (destacada = 0 OR visible = 1)
);
GO

/* Índices para las consultas más frecuentes */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Sesion_cliente')
    CREATE INDEX IX_Sesion_cliente ON dbo.Sesion(id_cliente);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Sesion_fecha')
    CREATE INDEX IX_Sesion_fecha ON dbo.Sesion(fecha_hora_inicio);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Pago_sesion')
    CREATE INDEX IX_Pago_sesion ON dbo.Pago(id_sesion);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FotoSesion_sesion')
    CREATE INDEX IX_FotoSesion_sesion ON dbo.FotoSesion(id_sesion);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FotoPortafolio_categoria')
    CREATE INDEX IX_FotoPortafolio_categoria ON dbo.FotoPortafolio(id_categoria);
GO

/* El estado de pago NO se guarda: se calcula aquí a partir de los pagos (regla RN-08). */
CREATE OR ALTER VIEW dbo.vw_SesionPago AS
SELECT
    s.id_sesion,
    s.precio_total,
    CAST(COALESCE(SUM(p.monto), 0) AS DECIMAL(10,2)) AS total_pagado,
    CAST(s.precio_total - COALESCE(SUM(p.monto), 0) AS DECIMAL(10,2)) AS saldo,
    CAST(CASE
            WHEN COALESCE(SUM(p.monto), 0) = 0 THEN N'Pendiente'
            WHEN COALESCE(SUM(p.monto), 0) < s.precio_total THEN N'Parcial'
            ELSE N'Pagado'
         END AS NVARCHAR(10)) AS estado_pago
FROM dbo.Sesion s
LEFT JOIN dbo.Pago p ON p.id_sesion = s.id_sesion
GROUP BY s.id_sesion, s.precio_total;
GO
