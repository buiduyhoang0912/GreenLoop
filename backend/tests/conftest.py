from io import BytesIO
import os
from pathlib import Path
from PIL import Image
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Ensure isolated test DB before importing app
TEST_DB_PATH = Path("./test_greenloop.db")
if TEST_DB_PATH.exists():
    TEST_DB_PATH.unlink()

os.environ["DATABASE_URL"] = "sqlite:///./test_greenloop.db"
os.environ["UPLOAD_DIR"] = "./test_uploads"
os.environ["AI_SERVICE_URL"] = "http://127.0.0.1:59999"

from app.api.v1.endpoints import chat as chat_endpoint
from app.core.config import get_settings
get_settings.cache_clear()
from app.core.database import engine, get_db
from app.core.seed import seed_initial_data
from app.main import app
from app.models import Base

test_engine = create_engine("sqlite:///./test_greenloop.db", connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
chat_endpoint.SessionLocal = TestingSessionLocal


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(scope="session", autouse=True)
def setup_test_database():
    Base.metadata.create_all(bind=test_engine)
    db = TestingSessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()
    yield
    test_engine.dispose()
    engine.dispose()
    if TEST_DB_PATH.exists():
        try:
            TEST_DB_PATH.unlink()
        except PermissionError:
            pass


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def make_test_image(filename: str = "pet_bottle.png", color=(40, 140, 220), size=(120, 120)) -> tuple[str, BytesIO, str]:
    img = Image.new("RGB", size, color)
    buf = BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return (filename, buf, "image/png")
