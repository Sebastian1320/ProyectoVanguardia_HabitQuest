from fastapi import APIRouter, Depends
from ..models import UsuarioDB
from ..schemas import Usuario, Estadisticas
from ..security import current_user

router = APIRouter(prefix='/usuarios', tags=['Usuarios'])

@router.get('/me', response_model=Usuario)
def perfil(user: UsuarioDB = Depends(current_user)):
    return user

@router.get('/me/estadisticas', response_model=Estadisticas)
def estadisticas(user: UsuarioDB = Depends(current_user)):
    # Los retos/cumplimientos pertenecen al módulo del integrante 3.
    return Estadisticas(usuario_id=user.id, xp_total=user.xp, nivel=user.nivel,
                        retos_completados=0, racha_dias=0, insignias=[])
