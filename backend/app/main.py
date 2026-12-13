import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .db import Base, engine
from . import models  # noqa: F401 - registra modelos SQLAlchemy
from . import models_retos  # noqa: F401 - registra retos y cumplimientos
from .routers import auth, usuarios, habitos, retos, grupos

@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)  # Demo; en producción usar migraciones
    yield

app = FastAPI(title='HabitQuest API', version='0.1.0', description='Autenticación, hábitos, grupos, retos y gamificación con MySQL', lifespan=lifespan)
origins = os.getenv('CORS_ORIGINS', 'http://localhost:5173').split(',')
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True, allow_methods=['*'], allow_headers=['*'])
app.include_router(auth.router)
app.include_router(usuarios.router)
app.include_router(habitos.router)
app.include_router(retos.router)
app.include_router(grupos.router)

@app.get('/health', tags=['Sistema'])
def health():
    return {'status': 'ok'}
