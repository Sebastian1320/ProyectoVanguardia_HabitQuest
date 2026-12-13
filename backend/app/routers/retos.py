from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import gamificacion
from ..db import get_db
from ..models import GrupoDB, UsuarioDB, grupo_miembros
from ..models_retos import CumplimientoDB, RetoDB
from ..schemas import Error
from ..schemas_retos import Cumplimiento, CumplimientoCrear, MiembroProgreso, ProgresoGrupal, Reto, RetoCrear
from ..security import current_user

router = APIRouter(prefix='/retos', tags=['Retos'])
XP_POR_CUMPLIMIENTO = 10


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
        puntos_base=XP_POR_CUMPLIMIENTO, estado=estado_reto(reto),
    )


def serializar_cumplimiento(c: CumplimientoDB) -> Cumplimiento:
    return Cumplimiento(
        id=c.id, reto_id=c.reto_id, usuario_id=c.usuario_id, fecha=c.fecha,
        registrado_en=gamificacion.de_utc_naive_a_local(c.registrado_en),
        estado=c.estado, puntos_otorgados=c.puntos_otorgados,
    )


def es_miembro(db: Session, grupo_id: int | None, user: UsuarioDB) -> bool:
    if grupo_id is None:
        return False
    return db.scalar(select(grupo_miembros.c.usuario_id).where(
        grupo_miembros.c.grupo_id == grupo_id, grupo_miembros.c.usuario_id == user.id)) is not None


def usuario_puede_ver(db: Session, reto: RetoDB, user: UsuarioDB) -> bool:
    if reto.modalidad == 'individual':
        return reto.creador_id == user.id
    # Un reto grupal lo ven los miembros de su grupo.
    return es_miembro(db, reto.grupo_id, user)


def obtener_reto_visible(db: Session, reto_id: int, user: UsuarioDB) -> RetoDB:
    reto = db.get(RetoDB, reto_id)
    if reto is None:
        raise HTTPException(status_code=404, detail='Reto no encontrado')
    if not usuario_puede_ver(db, reto, user):
        raise HTTPException(status_code=403, detail='No tienes acceso a este reto')
    return reto


@router.post('', response_model=Reto, status_code=status.HTTP_201_CREATED,
             responses={403: {'model': Error}, 404: {'model': Error}})
def crear_reto(datos: RetoCrear, user: UsuarioDB = Depends(current_user), db: Session = Depends(get_db)):
    if datos.modalidad == 'grupal':
        if db.get(GrupoDB, datos.grupo_id) is None:
            raise HTTPException(status_code=404, detail='Grupo no encontrado')
        if not es_miembro(db, datos.grupo_id, user):
            raise HTTPException(status_code=403, detail='Solo los miembros del grupo pueden crear retos grupales')
    reto = RetoDB(
        creador_id=user.id, titulo=datos.titulo, modalidad=datos.modalidad, grupo_id=datos.grupo_id,
        descripcion=datos.descripcion.strip() if datos.descripcion else None,
        fecha_inicio=datos.fecha_inicio, fecha_fin=datos.fecha_fin,
        hora_habilitacion=datos.hora_habilitacion, puntos_base=XP_POR_CUMPLIMIENTO,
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
    return [serializar_reto(r) for r in retos if usuario_puede_ver(db, r, user)]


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
        puntos_otorgados=XP_POR_CUMPLIMIENTO, evidencia_url=datos.evidencia_url,
    )
    db.add(cumplimiento)
    gamificacion.aplicar_xp(user, XP_POR_CUMPLIMIENTO)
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


@router.get('/{retoId}/progreso-grupal', response_model=ProgresoGrupal, tags=['Retos grupales'],
            responses={400: {'model': Error}, 403: {'model': Error}, 404: {'model': Error}})
def progreso_grupal(retoId: int, user: UsuarioDB = Depends(current_user), db: Session = Depends(get_db)):
    """Quién del grupo ya cumplió hoy y la racha del equipo (días seguidos en que cumplieron todos)."""
    reto = obtener_reto_visible(db, retoId, user)
    if reto.modalidad != 'grupal':
        raise HTTPException(status_code=400, detail='Este reto no es grupal')
    grupo = db.get(GrupoDB, reto.grupo_id)
    miembros = sorted(grupo.miembros, key=lambda m: m.id)
    ids = {m.id for m in miembros}
    filas = db.execute(
        select(CumplimientoDB.usuario_id, CumplimientoDB.fecha)
        .where(CumplimientoDB.reto_id == reto.id, CumplimientoDB.estado == 'validado')).all()
    hoy = gamificacion.ahora_local().date()
    por_dia: dict = {}
    por_usuario: dict[int, int] = {}
    for usuario_id, fecha in filas:
        if usuario_id not in ids:
            continue
        por_dia.setdefault(fecha, set()).add(usuario_id)
        por_usuario[usuario_id] = por_usuario.get(usuario_id, 0) + 1
    dias_completos = {dia for dia, quienes in por_dia.items() if quienes == ids}
    racha, maxima = gamificacion.calcular_rachas(dias_completos, hoy)
    hoy_quienes = por_dia.get(hoy, set())
    return ProgresoGrupal(
        reto_id=reto.id, grupo_id=grupo.id, grupo_nombre=grupo.nombre,
        total_miembros=len(miembros), cumplieron_hoy=len(hoy_quienes), racha_grupo=racha, racha_grupo_maxima=maxima,
        miembros=[MiembroProgreso(usuario_id=m.id, nombre=m.nombre, cumplio_hoy=m.id in hoy_quienes,
                                  dias_cumplidos=por_usuario.get(m.id, 0)) for m in miembros],
    )