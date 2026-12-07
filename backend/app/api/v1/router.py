from fastapi import APIRouter

from app.api.v1.endpoints import admin, auth, chat, collection, community, marketplace, wallet, waste

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(waste.router)
api_router.include_router(collection.router)
api_router.include_router(wallet.router)
api_router.include_router(marketplace.router)
api_router.include_router(community.router)
api_router.include_router(chat.router)
api_router.include_router(admin.router)
