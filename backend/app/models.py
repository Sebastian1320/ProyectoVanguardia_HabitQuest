from sqlalchemy import Column, ForeignKey, Index, Integer, String, Table
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .db import Base

grupo_miembros = Table(
    'grupo_miembros',
    Base.metadata,
    Column('grupo_id', ForeignKey('grupos.id', ondelete='CASCADE'), primary_key=True),
    Column('usuario_id', ForeignKey('usuarios.id', ondelete='CASCADE'), primary_key=True),
    Index('ix_grupo_miembros_usuario_id', 'usuario_id'),
)

class UsuarioDB(Base):
    __tablename__ = 'usuarios'
    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(120), nullable=False)
    correo: Mapped[str] = mapped_column(String(254), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    xp: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    nivel: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    habitos: Mapped[list['HabitoDB']] = relationship(back_populates='usuario', cascade='all, delete-orphan')
    grupos: Mapped[list['GrupoDB']] = relationship(back_populates='miembros', secondary=grupo_miembros)

class HabitoDB(Base):
    __tablename__ = 'habitos'
    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey('usuarios.id'), index=True, nullable=False)
    nombre: Mapped[str] = mapped_column(String(120), nullable=False)
    descripcion: Mapped[str | None] = mapped_column(String(500), nullable=True)
    frecuencia: Mapped[str] = mapped_column(String(12), nullable=False)
    usuario: Mapped[UsuarioDB] = relationship(back_populates='habitos')

class GrupoDB(Base):
    __tablename__ = 'grupos'
    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(120), nullable=False)
    descripcion: Mapped[str | None] = mapped_column(String(500), nullable=True)
    visibilidad: Mapped[str] = mapped_column(String(12), nullable=False)
    creador_id: Mapped[int] = mapped_column(ForeignKey('usuarios.id', ondelete='CASCADE'), index=True, nullable=False)
    codigo_invitacion: Mapped[str | None] = mapped_column(String(32), unique=True, nullable=True)
    miembros: Mapped[list[UsuarioDB]] = relationship(back_populates='grupos', secondary=grupo_miembros)
