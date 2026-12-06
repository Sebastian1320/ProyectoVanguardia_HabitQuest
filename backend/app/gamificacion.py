"""Reglas de gamificación: XP, niveles, rachas, insignias y recompensas."""
import os
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import UsuarioDB
from .models_retos import CumplimientoDB
from .schemas_retos import EstadisticasCompletas

ZONA = ZoneInfo(os.getenv('APP_TZ', 'America/Tegucigalpa'))
XP_POR_NIVEL = 100

# (nivel mínimo, recompensa)
RECOMPENSAS = [
    (2, 'Avatar explorador'),
    (3, 'Marco de perfil bronce'),
    (5, 'Título: Constante'),
    (8, 'Marco de perfil plata'),
    (10, 'Título: Maestro de hábitos'),
]

# (insignia, función que recibe cumplimientos, racha máxima y devuelve True si se gana)
INSIGNIAS = [
    ('Primer paso', lambda total, racha: total >= 1),
    ('Constante (3 días seguidos)', lambda total, racha: racha >= 3),
    ('Imparable (7 días seguidos)', lambda total, racha: racha >= 7),
    ('Veterano (25 retos)', lambda total, racha: total >= 25),
]


def ahora_local() -> datetime:
    return datetime.now(ZONA)


def nivel_para(xp: int) -> int:
    return 1 + max(xp, 0) // XP_POR_NIVEL


def aplicar_xp(user: UsuarioDB, puntos: int) -> None:
    """Suma XP y recalcula el nivel. El commit lo hace quien llama."""
    user.xp += puntos
    user.nivel = nivel_para(user.xp)


def calcular_rachas(fechas: set[date], hoy: date) -> tuple[int, int]:
    """Devuelve (racha_actual, racha_maxima). La racha actual sigue viva si el último día fue hoy o ayer."""
    if not fechas:
        return 0, 0
    maxima = actual_corrida = 0
    previa = None
    for f in sorted(fechas):
        actual_corrida = actual_corrida + 1 if previa and f - previa == timedelta(days=1) else 1
        maxima = max(maxima, actual_corrida)
        previa = f
    ultimo = max(fechas)
    actual = actual_corrida if ultimo >= hoy - timedelta(days=1) else 0
    return actual, maxima


def estadisticas(db: Session, user: UsuarioDB) -> EstadisticasCompletas:
    fechas = set(db.scalars(
        select(CumplimientoDB.fecha).where(CumplimientoDB.usuario_id == user.id, CumplimientoDB.estado == 'validado')
    ).all())
    total = db.scalar(
        select(func.count(CumplimientoDB.id)).where(CumplimientoDB.usuario_id == user.id, CumplimientoDB.estado == 'validado')
    ) or 0
    actual, maxima = calcular_rachas(fechas, ahora_local().date())
    return EstadisticasCompletas(
        usuario_id=user.id,
        xp_total=user.xp,
        nivel=user.nivel,
        retos_completados=total,
        racha_dias=actual,
        racha_maxima=maxima,
        insignias=[nombre for nombre, gana in INSIGNIAS if gana(total, maxima)],
        xp_nivel_actual=user.xp % XP_POR_NIVEL,
        xp_para_siguiente=XP_POR_NIVEL,
        recompensas=[nombre for nivel, nombre in RECOMPENSAS if user.nivel >= nivel],
    )


def a_utc_naive(dt: datetime) -> datetime:
    return dt.astimezone(timezone.utc).replace(tzinfo=None)


def de_utc_naive_a_local(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc).astimezone(ZONA)