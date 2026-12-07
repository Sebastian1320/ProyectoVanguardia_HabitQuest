CREATE DATABASE IF NOT EXISTS habitquest
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE habitquest;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(120) NOT NULL,
  correo VARCHAR(254) NOT NULL,
  password_hash VARCHAR(256) NOT NULL,
  xp INT NOT NULL DEFAULT 0,
  nivel INT NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY ix_usuarios_correo (correo)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS habitos (
  id INT NOT NULL AUTO_INCREMENT,
  usuario_id INT NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  descripcion VARCHAR(500) NULL,
  frecuencia VARCHAR(12) NOT NULL,
  PRIMARY KEY (id),
  KEY ix_habitos_usuario_id (usuario_id),
  CONSTRAINT habitos_usuario_id_fk FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS grupos (
  id INT NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(120) NOT NULL,
  descripcion VARCHAR(500) NULL,
  visibilidad VARCHAR(12) NOT NULL,
  creador_id INT NOT NULL,
  codigo_invitacion VARCHAR(32) NULL,
  PRIMARY KEY (id),
  KEY ix_grupos_creador_id (creador_id),
  UNIQUE KEY ix_grupos_codigo_invitacion (codigo_invitacion),
  CONSTRAINT grupos_creador_id_fk FOREIGN KEY (creador_id) REFERENCES usuarios (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS grupo_miembros (
  grupo_id INT NOT NULL,
  usuario_id INT NOT NULL,
  PRIMARY KEY (grupo_id, usuario_id),
  KEY ix_grupo_miembros_usuario_id (usuario_id),
  CONSTRAINT grupo_miembros_grupo_id_fk FOREIGN KEY (grupo_id) REFERENCES grupos (id) ON DELETE CASCADE,
  CONSTRAINT grupo_miembros_usuario_id_fk FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS retos (
  id INT NOT NULL AUTO_INCREMENT,
  creador_id INT NOT NULL,
  titulo VARCHAR(120) NOT NULL,
  descripcion VARCHAR(500) NULL,
  modalidad VARCHAR(12) NOT NULL,
  grupo_id INT NULL,
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  hora_habilitacion VARCHAR(5) NULL,
  puntos_base INT NOT NULL,
  PRIMARY KEY (id),
  KEY ix_retos_creador_id (creador_id),
  KEY ix_retos_grupo_id (grupo_id),
  CONSTRAINT retos_creador_id_fk FOREIGN KEY (creador_id) REFERENCES usuarios (id),
  CONSTRAINT retos_grupo_id_fk FOREIGN KEY (grupo_id) REFERENCES grupos (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cumplimientos (
  id INT NOT NULL AUTO_INCREMENT,
  reto_id INT NOT NULL,
  usuario_id INT NOT NULL,
  fecha DATE NOT NULL,
  registrado_en DATETIME NOT NULL,
  estado VARCHAR(12) NOT NULL DEFAULT 'validado',
  puntos_otorgados INT NOT NULL DEFAULT 0,
  evidencia_url VARCHAR(500) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cumplimiento_reto_usuario_fecha (reto_id, usuario_id, fecha),
  KEY ix_cumplimientos_reto_id (reto_id),
  KEY ix_cumplimientos_usuario_id (usuario_id),
  CONSTRAINT cumplimientos_reto_id_fk FOREIGN KEY (reto_id) REFERENCES retos (id) ON DELETE CASCADE,
  CONSTRAINT cumplimientos_usuario_id_fk FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
) ENGINE=InnoDB;
