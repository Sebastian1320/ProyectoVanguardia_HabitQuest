from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import UsuarioDB
from ..schemas import RegistroUsuario, Login, Token, Usuario, Error
from ..security import create_token, hash_password, verify_password

router = APIRouter(prefix='/auth', tags=['Autenticación'])

@router.post('/registro', response_model=Usuario, status_code=201, responses={409: {'model': Error}})
def registro(datos: RegistroUsuario, db: Session = Depends(get_db)):
    correo = str(datos.correo).lower()
    if db.scalar(select(UsuarioDB).where(UsuarioDB.correo == correo)):
        raise HTTPException(status_code=409, detail='El correo ya está registrado')
    user = UsuarioDB(nombre=datos.nombre.strip(), correo=correo, password_hash=hash_password(datos.contrasena))
    db.add(user)
    db.commit()
    db.refresh(user)
    return user

@router.post('/login', response_model=Token, responses={401: {'model': Error}})
def login(datos: Login, db: Session = Depends(get_db)):
    user = db.scalar(select(UsuarioDB).where(UsuarioDB.correo == str(datos.correo).lower()))
    if user is None or not verify_password(datos.contrasena, user.password_hash):
        raise HTTPException(status_code=401, detail='Credenciales incorrectas')
    return Token(access_token=create_token(user.id))
