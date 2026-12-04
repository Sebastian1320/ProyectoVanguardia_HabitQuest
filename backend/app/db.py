import os
from sqlalchemy import URL, create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# Mantiene la URL local existente. En Docker/Kubernetes construye la URL
# con SQLAlchemy para soportar contraseñas con caracteres especiales.
if os.getenv('DB_HOST'):
    database_url = URL.create(
        'mysql+pymysql',
        username=os.getenv('DB_USER', 'habitquest'),
        password=os.environ['DB_PASSWORD'],
        host=os.environ['DB_HOST'],
        port=int(os.getenv('DB_PORT', '3306')),
        database=os.getenv('DB_NAME', 'habitquest'),
    )
else:
    database_url = os.getenv('DATABASE_URL')
    if not database_url:
        raise RuntimeError('Define DATABASE_URL o DB_HOST/DB_PASSWORD. Consulta README_DOCKER_K8S.md')

connect_args = {'check_same_thread': False} if str(database_url).startswith('sqlite') else {}
engine = create_engine(database_url, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)

class Base(DeclarativeBase):
    pass

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
