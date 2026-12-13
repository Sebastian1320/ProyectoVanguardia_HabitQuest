from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .schemas import Estadisticas


class RetoCrear(BaseModel):
    model_config = ConfigDict(extra="forbid")
    titulo: str = Field(min_length=3, max_length=120, examples=['Despertarse temprano'])
    descripcion: str | None = Field(default=None, max_length=500)
    modalidad: Literal['individual', 'grupal']
    grupo_id: int | None = Field(default=None, ge=1)
    fecha_inicio: date
    fecha_fin: date
    hora_habilitacion: str | None = Field(default=None, pattern=r'^([01][0-9]|2[0-3]):[0-5][0-9]$', examples=['05:00'])

    @field_validator('titulo')
    @classmethod
    def titulo_sin_espacios(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 3:
            raise ValueError('El título debe tener al menos 3 caracteres')
        return v

    @model_validator(mode='after')
    def validar_reglas(self):
        if self.fecha_fin < self.fecha_inicio:
            raise ValueError('fecha_fin no puede ser anterior a fecha_inicio')
        if self.modalidad == 'grupal' and self.grupo_id is None:
            raise ValueError('grupo_id es obligatorio en retos grupales')
        if self.modalidad == 'individual' and self.grupo_id is not None:
            raise ValueError('Un reto individual no lleva grupo_id')
        return self


class Reto(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    creador_id: int
    titulo: str
    descripcion: str | None = None
    modalidad: Literal['individual', 'grupal']
    grupo_id: int | None = None
    fecha_inicio: date
    fecha_fin: date
    hora_habilitacion: str | None = None
    puntos_base: Literal[10] = Field(description="XP fijos por cumplimiento, asignados por el servidor")
    estado: Literal['programado', 'activo', 'finalizado']


class CumplimientoCrear(BaseModel):
    model_config = ConfigDict(extra="forbid")
    fecha: date
    evidencia_url: str | None = Field(default=None, max_length=500, pattern=r'^https?://\S+$')


class Cumplimiento(BaseModel):
    id: int
    reto_id: int
    usuario_id: int
    fecha: date
    registrado_en: datetime
    estado: Literal['registrado', 'validado', 'rechazado']
    puntos_otorgados: int = 0


class InsigniaEstado(BaseModel):
    nombre: str
    icono: str
    descripcion: str
    desbloqueada: bool
    secreta: bool = False


class RecompensaEstado(BaseModel):
    nombre: str
    icono: str
    nivel: int  # nivel mínimo para desbloquearla
    desbloqueada: bool


class EstadisticasCompletas(Estadisticas):
    """Estadisticas de Sebastian + campos de gamificación (solo agrega, no cambia nada)."""
    racha_maxima: int = 0
    xp_nivel_actual: int = 0       # XP acumulada dentro del nivel actual
    xp_para_siguiente: int = 100   # XP que dura cada nivel
    recompensas: list[str] = []
    titulo_nivel: str = 'Novato'
    catalogo_insignias: list[InsigniaEstado] = []
    catalogo_recompensas: list[RecompensaEstado] = []
    fechas_actividad: list[date] = Field(default_factory=list)



class MiembroProgreso(BaseModel):
    usuario_id: int
    nombre: str
    cumplio_hoy: bool
    dias_cumplidos: int


class ProgresoGrupal(BaseModel):
    reto_id: int
    grupo_id: int
    grupo_nombre: str
    total_miembros: int
    cumplieron_hoy: int
    racha_grupo: int          # días seguidos en que TODOS los miembros cumplieron
    racha_grupo_maxima: int
    miembros: list[MiembroProgreso]