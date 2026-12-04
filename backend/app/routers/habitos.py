from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import HabitoDB, UsuarioDB
from ..schemas import Habito, HabitoCrear
from ..security import current_user

router = APIRouter(prefix='/habitos', tags=['Hábitos'])


@router.post('', response_model=Habito, status_code=status.HTTP_201_CREATED)
def crear_habito(datos: HabitoCrear, user: UsuarioDB = Depends(current_user), db: Session = Depends(get_db)):
    if not datos.nombre.strip():
        raise HTTPException(status_code=422, detail='El nombre del hábito no puede estar vacío')
    nuevo = HabitoDB(
        usuario_id=user.id,
        nombre=datos.nombre.strip(),
        descripcion=datos.descripcion.strip() if datos.descripcion else None,
        frecuencia=datos.frecuencia,
    )
    db.add(nuevo)
    db.commit()
    db.refresh(nuevo)
    return nuevo


@router.get('', response_model=list[Habito])
def listar_habitos(user: UsuarioDB = Depends(current_user), db: Session = Depends(get_db)):
    return db.scalars(select(HabitoDB).where(HabitoDB.usuario_id == user.id).order_by(HabitoDB.id.desc())).all()


@router.delete('/{habitoId}', status_code=status.HTTP_204_NO_CONTENT)
def eliminar_habito(habitoId: int, user: UsuarioDB = Depends(current_user), db: Session = Depends(get_db)):
    habito = db.get(HabitoDB, habitoId)
    if not habito:
        raise HTTPException(status_code=404, detail='Hábito no encontrado')
    if habito.usuario_id != user.id:
        raise HTTPException(status_code=403, detail='No puedes eliminar hábitos de otro usuario')
    db.delete(habito)
    db.commit()
    return None


@router.patch('/{habitoId}', response_model=Habito)
def actualizar_habito(habitoId: int, datos: HabitoCrear, user: UsuarioDB = Depends(current_user), db: Session = Depends(get_db)):
    """Edita los campos definidos en el formulario original de hábitos."""
    habito = db.get(HabitoDB, habitoId)
    if habito is None:
        raise HTTPException(status_code=404, detail='Hábito no encontrado')
    if habito.usuario_id != user.id:
        raise HTTPException(status_code=403, detail='No puedes modificar hábitos de otro usuario')
    nombre = datos.nombre.strip()
    if len(nombre) < 3:
        raise HTTPException(status_code=422, detail='El nombre debe tener al menos 3 caracteres')
    habito.nombre = nombre
    habito.descripcion = datos.descripcion.strip() or None if datos.descripcion else None
    habito.frecuencia = datos.frecuencia
    db.commit()
    db.refresh(habito)
    return habito
