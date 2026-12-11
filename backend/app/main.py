from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, select, text

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.database import SessionLocal, engine
from app.core.exceptions import register_exception_handlers
from app.core.logging import logger
from app.core.seed import seed_initial_data
from app.models import Base, User

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    logger.info("Starting GreenLoop Backend (%s)...", settings.ENVIRONMENT)
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    insp = inspect(engine)
    existing_tables = set(insp.get_table_names())
    required_tables = {t.name for t in Base.metadata.sorted_tables}
    if not required_tables.issubset(existing_tables):
        Base.metadata.create_all(bind=engine)

    # Safe additive column sync for existing local SQLite databases
    if settings.DATABASE_URL.startswith("sqlite"):
        if "collection_points" in existing_tables:
            existing_cols = {c["name"] for c in insp.get_columns("collection_points")}
            with engine.begin() as conn:
                if "contact_name" not in existing_cols:
                    conn.execute(text("ALTER TABLE collection_points ADD COLUMN contact_name VARCHAR(150)"))
                if "facebook_url" not in existing_cols:
                    conn.execute(text("ALTER TABLE collection_points ADD COLUMN facebook_url VARCHAR(300)"))
                if "description" not in existing_cols:
                    conn.execute(text("ALTER TABLE collection_points ADD COLUMN description TEXT"))
        if "collection_requests" in existing_tables:
            req_cols = {c["name"] for c in insp.get_columns("collection_requests")}
            with engine.begin() as conn:
                if "image_url" not in req_cols:
                    conn.execute(text("ALTER TABLE collection_requests ADD COLUMN image_url TEXT"))
        if "post_images" in existing_tables:
            pi_cols = {c["name"] for c in insp.get_columns("post_images")}
            with engine.begin() as conn:
                if "media_type" not in pi_cols:
                    conn.execute(text("ALTER TABLE post_images ADD COLUMN media_type VARCHAR(20) NOT NULL DEFAULT 'IMAGE'"))
        if "post_likes" in existing_tables:
            pl_cols = {c["name"] for c in insp.get_columns("post_likes")}
            with engine.begin() as conn:
                if "reaction_type" not in pl_cols:
                    conn.execute(text("ALTER TABLE post_likes ADD COLUMN reaction_type VARCHAR(20) NOT NULL DEFAULT 'LIKE'"))

    db = SessionLocal()
    try:
        has_any_user = db.execute(select(User.id).limit(1)).scalar_one_or_none()
        if not has_any_user:
            seed_initial_data(db)
    finally:
        db.close()
    yield
    logger.info("Shutting down GreenLoop Backend...")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="GreenLoop – Smart Recycling & Circular Economy Platform API",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

uploads_path = Path(settings.UPLOAD_DIR)
uploads_path.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(uploads_path)), name="uploads")

app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "ok", "service": "greenloop-backend", "version": settings.APP_VERSION}
