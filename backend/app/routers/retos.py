from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import gamificacion
from ..db import get_db
from ..models import UsuarioDB
from ..models_retos import CumplimientoDB, RetoDB
from ..schemas import Error
from ..schemas_retos import Cumplimiento, CumplimientoCrear, Reto, RetoCrear
from ..security import current_user

router = APIRouter(prefix='/retos', tags=['Retos'])


def estado_reto(reto: RetoDB) -> str:
    hoy = gamificacion.ahora_local().date()
    if hoy < reto.fecha_inicio:
        return 'programado'
    if hoy > reto.fecha_fin:
        return 'finalizado'
    return 'activo'


def serializar_reto(reto: RetoDB) -> Reto:
    return Reto(
        id=reto.id, creador_id=reto.creador_id, titulo=reto.titulo, descripcion=reto.descripcion,
        modalidad=reto.modalidad, grupo_id=reto.grupo_id, fecha_inicio=reto.fecha_inicio,
        fecha_fin=reto.fecha_fin, hora_habilitacion=reto.hora_habilitacion,
        puntos_base=reto.puntos_base, estado=estado_reto(reto),
    )


def serializar_cumplimiento(c: CumplimientoDB) -> Cumplimiento:
    return Cumplimiento(
        id=c.id, reto_id=c.reto_id, usuario_id=c.usuario_id, fecha=c.fecha,
        registrado_en=gamificacion.de_utc_naive_a_local(c.registrado_en),
        estado=c.estado, puntos_otorgados=c.puntos_otorgados,
    )


def usuario_puede_ver(reto: RetoDB, user: UsuarioDB) -> bool:
    if reto.modalidad == 'individual':
        return reto.creador_id == user.id
    # TODO un reto grupal lo ven los miembros de reto.grupo_id. cuando haya avance
    return False


def obtener_reto_visible(db: Session, reto_id: int, user: UsuarioDB) -> RetoDB:
    reto = db.get(RetoDB, reto_id)
    if reto is None:
        raise HTTPException(status_code=404, detail='Reto no encontrado')
    if not usuario_puede_ver(reto, user):
        raise HTTPException(status_code=403, detail='No tienes acceso a este reto')
    return reto


@router.post('', response_model=Reto, status_code=status.HTTP_201_CREATED,
             responses={501: {'model': Error}})
def crear_reto(datos: RetoCrear, user: UsuarioDB = Depends(current_user), db: Session = Depends(get_db)):
    if datos.modalidad == 'grupal':
        # TODO (validar que user es miembro de datos.grupo_id y quitar este bloque. cuando haya avance
        raise HTTPException(status_code=501, detail='Los retos grupales estarán disponibles al integrar el módulo de grupos')
    reto = RetoDB(
        creador_id=user.id, titulo=datos.titulo, modalidad=datos.modalidad, grupo_id=None,
        descripcion=datos.descripcion.strip() if datos.descripcion else None,
        fecha_inicio=datos.fecha_inicio, fecha_fin=datos.fecha_fin,
        hora_habilitacion=datos.hora_habilitacion, puntos_base=datos.puntos_base,
    )
    db.add(reto)
    db.commit()
    db.refresh(reto)
    return serializar_reto(reto)


@router.get('', response_model=list[Reto])
def listar_retos(
    modalidad: Literal['individual', 'grupal'] | None = Query(default=None),
    grupo_id: int | None = Query(default=None, ge=1),
    user: UsuarioDB = Depends(current_user),
    db: Session = Depends(get_db),
):
    consulta = select(RetoDB).order_by(RetoDB.id.desc())
    if modalidad:
        consulta = consulta.where(RetoDB.modalidad == modalidad)
    if grupo_id:
        consulta = consulta.where(RetoDB.grupo_id == grupo_id)
    retos = db.scalars(consulta).all()
    return [serializar_reto(r) for r in retos if usuario_puede_ver(r, user)]


@router.get('/{retoId}', response_model=Reto)
def detalle_reto(retoId: int, user: UsuarioDB = Depends(current_user), db: Session = Depends(get_db)):
    return serializar_reto(obtener_reto_visible(db, retoId, user))


@router.post('/{retoId}/cumplimientos', response_model=Cumplimiento, status_code=status.HTTP_201_CREATED,
             tags=['Cumplimientos'])
def registrar_cumplimiento(retoId: int, datos: CumplimientoCrear,
                           user: UsuarioDB = Depends(current_user), db: Session = Depends(get_db)):
    reto = obtener_reto_visible(db, retoId, user)
    ahora = gamificacion.ahora_local()
    if datos.fecha != ahora.date():
        raise HTTPException(status_code=422, detail='Solo puedes registrar el cumplimiento de hoy')
    if not (reto.fecha_inicio <= datos.fecha <= reto.fecha_fin):
        raise HTTPException(status_code=422, detail='El reto no está activo en esa fecha')
    if reto.hora_habilitacion and ahora.strftime('%H:%M') < reto.hora_habilitacion:
        raise HTTPException(status_code=422, detail=f'Disponible desde las {reto.hora_habilitacion}')
    existe = db.scalar(select(CumplimientoDB.id).where(
        CumplimientoDB.reto_id == reto.id, CumplimientoDB.usuario_id == user.id, CumplimientoDB.fecha == datos.fecha))
    if existe:
        raise HTTPException(status_code=409, detail='Ya registraste este reto hoy')
    # Los puntos los decide el servidor, no el cliente.
    cumplimiento = CumplimientoDB(
        reto_id=reto.id, usuario_id=user.id, fecha=datos.fecha,
        registrado_en=gamificacion.a_utc_naive(ahora), estado='validado',
        puntos_otorgados=reto.puntos_base, evidencia_url=datos.evidencia_url,
    )
    db.add(cumplimiento)
    gamificacion.aplicar_xp(user, reto.puntos_base)
    try:
        db.commit()
    except IntegrityError:  # evita dos clics simultáneos: gana uno solo
        db.rollback()
        raise HTTPException(status_code=409, detail='Ya registraste este reto hoy')
    db.refresh(cumplimiento)
    return serializar_cumplimiento(cumplimiento)


@router.get('/{retoId}/cumplimientos', response_model=list[Cumplimiento], tags=['Cumplimientos'])
def listar_cumplimientos(retoId: int, user: UsuarioDB = Depends(current_user), db: Session = Depends(get_db)):
    reto = obtener_reto_visible(db, retoId, user)
    filas = db.scalars(
        select(CumplimientoDB).where(CumplimientoDB.reto_id == reto.id, CumplimientoDB.usuario_id == user.id)
        .order_by(CumplimientoDB.fecha.desc())).all()
    return [serializar_cumplimiento(c) for c in filas]