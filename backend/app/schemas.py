from typing import Literal
from pydantic import BaseModel, EmailStr, Field, ConfigDict

class RegistroUsuario(BaseModel):
    nombre: str = Field(min_length=2, max_length=120, examples=['Ana López'])
    correo: EmailStr = Field(examples=['ana@example.com'])
    contrasena: str = Field(min_length=8, max_length=128, examples=['ClaveSegura123'])

class Login(BaseModel):
    correo: EmailStr
    contrasena: str

class Token(BaseModel):
    access_token: str
    token_type: Literal['bearer'] = 'bearer'

class Usuario(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nombre: str
    correo: EmailStr
    xp: int
    nivel: int

class HabitoCrear(BaseModel):
    nombre: str = Field(min_length=3, max_length=120)
    descripcion: str | None = Field(default=None, max_length=500)
    frecuencia: Literal['diaria','semanal']

class Habito(HabitoCrear):
    model_config = ConfigDict(from_attributes=True)
    id: int
    usuario_id: int

class Estadisticas(BaseModel):
    usuario_id: int
    xp_total: int
    nivel: int
    retos_completados: int = 0
    racha_dias: int = 0
    insignias: list[str] = []

class Error(BaseModel):
    detail: str
