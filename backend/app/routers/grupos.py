import secrets
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from .. import gamificacion
from ..db import get_db
from ..models import GrupoDB, UsuarioDB, grupo_miembros
from ..models_retos import CumplimientoDB, RetoDB
from ..schemas import Usuario
from ..schemas_grupos import Grupo, GrupoCrear, MensajeGrupo, Ranking, RankingEntrada, UnirseGrupo, UnirsePorCodigo
from ..security import current_user

router = APIRouter(prefix='/grupos', tags=['Grupos'])


def serializar_grupo(grupo: GrupoDB, user: UsuarioDB) -> Grupo:
    return Grupo(
        id=grupo.id,
        nombre=grupo.nombre,
        descripcion=grupo.descripcion,
        visibilidad=grupo.visibilidad,
        creador_id=grupo.creador_id,
        miembros=sorted(miembro.id for miembro in grupo.miembros),
        codigo_invitacion=grupo.codigo_invitacion if grupo.creador_id == user.id else None,
    )


def obtener_grupo(db: Session, grupo_id: int) -> GrupoDB:
    grupo = db.scalar(
        select(GrupoDB).options(selectinload(GrupoDB.miembros)).where(GrupoDB.id == grupo_id)
    )
    if grupo is None:
        raise HTTPException(status_code=404, detail='Grupo no encontrado')
    return grupo


def es_miembro(grupo: GrupoDB, user: UsuarioDB) -> bool:
    return any(miembro.id == user.id for miembro in grupo.miembros)


def verificar_visibilidad(grupo: GrupoDB, user: UsuarioDB) -> None:
    if grupo.visibilidad == 'privado' and not es_miembro(grupo, user):
        raise HTTPException(status_code=403, detail='No tienes acceso a este grupo')


@router.post('', response_model=Grupo, status_code=status.HTTP_201_CREATED)
def crear_grupo(
    datos: GrupoCrear,
    user: UsuarioDB = Depends(current_user),
    db: Session = Depends(get_db),
):
    grupo = GrupoDB(
        nombre=datos.nombre,
        descripcion=datos.descripcion,
        visibilidad=datos.visibilidad,
        creador_id=user.id,
        codigo_invitacion=secrets.token_urlsafe(9) if datos.visibilidad == 'privado' else None,
    )
    grupo.miembros.append(user)
    db.add(grupo)
    db.commit()
    db.refresh(grupo)
    return serializar_grupo(grupo, user)


@router.get('', response_model=list[Grupo])
def listar_grupos(
    solo_mios: bool = Query(default=False),
    user: UsuarioDB = Depends(current_user),
    db: Session = Depends(get_db),
):
    pertenencia = select(grupo_miembros.c.grupo_id).where(grupo_miembros.c.usuario_id == user.id)
    consulta = select(GrupoDB).options(selectinload(GrupoDB.miembros)).order_by(GrupoDB.id.desc())
    if solo_mios:
        consulta = consulta.where(or_(GrupoDB.creador_id == user.id, GrupoDB.id.in_(pertenencia)))
    else:
        consulta = consulta.where(
            or_(GrupoDB.visibilidad == 'publico', GrupoDB.creador_id == user.id, GrupoDB.id.in_(pertenencia))
        )
    grupos = db.scalars(consulta).all()
    return [serializar_grupo(grupo, user) for grupo in grupos]


def agregar_miembro(db: Session, grupo: GrupoDB, user: UsuarioDB) -> None:
    if es_miembro(grupo, user):
        raise HTTPException(status_code=409, detail='Ya perteneces a este grupo')
    grupo.miembros.append(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail='Ya perteneces a este grupo')


@router.post('/unirse', response_model=Grupo)
def unirse_por_codigo(
    datos: UnirsePorCodigo,
    user: UsuarioDB = Depends(current_user),
    db: Session = Depends(get_db),
):
    grupo = db.scalar(select(GrupoDB).options(selectinload(GrupoDB.miembros)).where(
        GrupoDB.visibilidad == 'privado', GrupoDB.codigo_invitacion == datos.codigo_invitacion))
    # MySQL puede comparar cadenas sin distinguir mayúsculas; el código debe coincidir exactamente.
    if grupo is None or not secrets.compare_digest(grupo.codigo_invitacion or '', datos.codigo_invitacion):
        raise HTTPException(status_code=404, detail='Código de invitación inválido')
    agregar_miembro(db, grupo, user)
    db.refresh(grupo)
    return serializar_grupo(grupo, user)


@router.post('/{grupo_id}/unirse', response_model=MensajeGrupo)
def unirse_grupo(
    grupo_id: int,
    datos: UnirseGrupo,
    user: UsuarioDB = Depends(current_user),
    db: Session = Depends(get_db),
):
    grupo = obtener_grupo(db, grupo_id)
    if grupo.visibilidad == 'privado' and not secrets.compare_digest(
        (grupo.codigo_invitacion or '').encode(), (datos.codigo_invitacion or '').encode()
    ):
        raise HTTPException(status_code=403, detail='Código de invitación inválido')
    agregar_miembro(db, grupo, user)
    return MensajeGrupo(mensaje='Te has unido al grupo')


@router.get('/{grupo_id}/miembros', response_model=list[Usuario])
def listar_miembros(
    grupo_id: int,
    user: UsuarioDB = Depends(current_user),
    db: Session = Depends(get_db),
):
    grupo = obtener_grupo(db, grupo_id)
    verificar_visibilidad(grupo, user)
    return sorted(grupo.miembros, key=lambda miembro: (miembro.nombre.casefold(), miembro.id))


@router.get('/{grupo_id}/ranking', response_model=Ranking)
def ranking_grupo(
    grupo_id: int,
    periodo: Literal['semanal', 'mensual', 'general'] = Query(default='semanal'),
    user: UsuarioDB = Depends(current_user),
    db: Session = Depends(get_db),
):
    grupo = obtener_grupo(db, grupo_id)
    if not es_miembro(grupo, user):
        raise HTTPException(status_code=403, detail='Solo los integrantes pueden consultar el ranking')

    hoy = gamificacion.ahora_local().date()
    cumplimiento_filtros = [
        CumplimientoDB.usuario_id == UsuarioDB.id,
        CumplimientoDB.estado == 'validado',
        CumplimientoDB.reto_id.in_(select(RetoDB.id).where(RetoDB.grupo_id == grupo.id)),
    ]
    if periodo == 'semanal':
        inicio = hoy - timedelta(days=hoy.weekday())
        cumplimiento_filtros.extend([CumplimientoDB.fecha >= inicio, CumplimientoDB.fecha <= hoy])
    elif periodo == 'mensual':
        inicio = hoy.replace(day=1)
        cumplimiento_filtros.extend([CumplimientoDB.fecha >= inicio, CumplimientoDB.fecha <= hoy])

    puntos_query = (
        select(
            UsuarioDB.id,
            UsuarioDB.nombre,
            func.coalesce(func.sum(CumplimientoDB.puntos_otorgados), 0).label('puntos'),
        )
        .join(grupo_miembros, grupo_miembros.c.usuario_id == UsuarioDB.id)
        .outerjoin(CumplimientoDB, and_(*cumplimiento_filtros))
        .where(grupo_miembros.c.grupo_id == grupo.id)
        .group_by(UsuarioDB.id, UsuarioDB.nombre)
    )

    filas = db.execute(puntos_query).all()
    filas.sort(key=lambda fila: (-fila.puntos, fila.nombre.casefold(), fila.id))
    return Ranking(
        grupo_id=grupo.id,
        periodo=periodo,
        participantes=[
            RankingEntrada(posicion=posicion, usuario_id=fila.id, nombre=fila.nombre, puntos=fila.puntos)
            for posicion, fila in enumerate(filas, start=1)
        ],
    )
