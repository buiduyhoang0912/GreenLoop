# GreenLoop – REST API & WebSocket Specification

Base URL: `/api/v1` | Swagger UI: `/docs`

## Quy ước Response Envelope
- Thành công: `{ "success": true, "message": "...", "data": ..., "meta": ... }`
- Lỗi: `{ "success": false, "message": "...", "errors": [{ "field": "...", "message": "..." }] }`

## Nhóm Endpoint chính
1. **Auth & Profile**: `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`, `/users/me`
2. **AI Scan & Waste**: `/ai/scans` (POST multipart, GET list/detail), `/ai/scans/{id}/confirm`, `/ai/scans/{id}/feedback`, `/waste/categories`, `/waste/materials`, `/waste/materials/{id}/guide`
3. **Collection Points**: `/collection-points`, `/collection-points/nearby`, `/collection-points/{id}`, `/collection-points/{id}/materials`, `/collector/collection-points`, `/admin/collection-points/{id}/verify`
4. **Recycling Workflow**: `/collection-requests`, `/collection-requests/{id}/cancel`, `/collector/requests`, `/collector/requests/{id}/accept`, `/collector/requests/{id}/reject`, `/collector/requests/{id}/confirm-weight`, `/collector/requests/{id}/complete`
5. **Wallet & Rewards**: `/wallet`, `/wallet/transactions`, `/rewards`, `/rewards/{id}`, `/rewards/{id}/redeem`, `/my-vouchers`
6. **Marketplace**: `/products`, `/products/{id}`, `/products/{id}/status`, `/product-categories`
7. **Community & Reports**: `/posts`, `/posts/{id}`, `/posts/{id}/like`, `/posts/{id}/comments`, `/reports`
8. **Chat & Notifications**: `/conversations`, `/conversations/{id}/messages`, `/conversations/{id}/read`, `/notifications`, `/notifications/{id}/read`, WebSocket `/api/v1/ws/conversations/{conversation_id}?token=<JWT>`
9. **Admin**: `/admin/dashboard`, `/admin/users`, `/admin/users/{id}/status`, `/admin/collectors`, `/admin/collectors/{id}/verify`, `/admin/recycling-transactions`, `/admin/reports`, `/admin/rewards`, `/admin/sorting-guides`
