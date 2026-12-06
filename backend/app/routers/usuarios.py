from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from .. import gamificacion
from ..db import get_db
from ..models import UsuarioDB
from ..schemas import Usuario
from ..schemas_retos import EstadisticasCompletas
from ..security import current_user

router = APIRouter(prefix='/usuarios', tags=['Usuarios'])

@router.get('/me', response_model=Usuario)
def perfil(user: UsuarioDB = Depends(current_user)):
    return user

@router.get('/me/estadisticas', response_model=EstadisticasCompletas)
def estadisticas(user: UsuarioDB = Depends(current_user), db: Session = Depends(get_db)):
    return gamificacion.estadisticas(db, user)