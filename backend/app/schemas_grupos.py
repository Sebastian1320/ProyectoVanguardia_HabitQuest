from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .schemas import Usuario


class GrupoCrear(BaseModel):
    nombre: str = Field(min_length=3, max_length=120)
    descripcion: str | None = Field(default=None, max_length=500)
    visibilidad: Literal['publico', 'privado']

    @field_validator('nombre')
    @classmethod
    def nombre_sin_espacios(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 3:
            raise ValueError('El nombre debe tener al menos 3 caracteres')
        return value

    @field_validator('descripcion')
    @classmethod
    def descripcion_limpia(cls, value: str | None) -> str | None:
        return value.strip() or None if value else None


class Grupo(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nombre: str
    descripcion: str | None
    visibilidad: Literal['publico', 'privado']
    creador_id: int
    miembros: list[int]
    codigo_invitacion: str | None = None


class UnirseGrupo(BaseModel):
    codigo_invitacion: str | None = Field(default=None, min_length=1, max_length=32)


class UnirsePorCodigo(BaseModel):
    codigo_invitacion: str = Field(min_length=1, max_length=32, pattern=r"^[A-Za-z0-9_-]+$")


class MensajeGrupo(BaseModel):
    mensaje: str


class RankingEntrada(BaseModel):
    posicion: int
    usuario_id: int
    nombre: str
    puntos: int


class Ranking(BaseModel):
    grupo_id: int
    periodo: Literal['semanal', 'mensual', 'general']
    participantes: list[RankingEntrada]
