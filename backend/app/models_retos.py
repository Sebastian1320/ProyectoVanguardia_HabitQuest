from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


class RetoDB(Base):
    __tablename__ = 'retos'
    id: Mapped[int] = mapped_column(primary_key=True)
    creador_id: Mapped[int] = mapped_column(ForeignKey('usuarios.id'), index=True, nullable=False)
    titulo: Mapped[str] = mapped_column(String(120), nullable=False)
    descripcion: Mapped[str | None] = mapped_column(String(500), nullable=True)
    modalidad: Mapped[str] = mapped_column(String(12), nullable=False)
    # sin ForeignKey por los momentos del avance 
    # agregar ForeignKey('grupos.id') cuando tengamos el avance
    grupo_id: Mapped[int | None] = mapped_column(Integer, index=True, nullable=True)
    fecha_inicio: Mapped[date] = mapped_column(Date, nullable=False)
    fecha_fin: Mapped[date] = mapped_column(Date, nullable=False)
    hora_habilitacion: Mapped[str | None] = mapped_column(String(5), nullable=True)
    puntos_base: Mapped[int] = mapped_column(Integer, nullable=False)


class CumplimientoDB(Base):
    __tablename__ = 'cumplimientos'
    __table_args__ = (UniqueConstraint('reto_id', 'usuario_id', 'fecha', name='uq_cumplimiento_reto_usuario_fecha'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    reto_id: Mapped[int] = mapped_column(ForeignKey('retos.id', ondelete='CASCADE'), index=True, nullable=False)
    usuario_id: Mapped[int] = mapped_column(ForeignKey('usuarios.id'), index=True, nullable=False)
    fecha: Mapped[date] = mapped_column(Date, nullable=False)
    registrado_en: Mapped[datetime] = mapped_column(DateTime, nullable=False)  # UTC sin zona
    estado: Mapped[str] = mapped_column(String(12), nullable=False, default='validado')
    puntos_otorgados: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    evidencia_url: Mapped[str | None] = mapped_column(String(500), nullable=True)