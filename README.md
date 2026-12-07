# GreenLoop – Smart Recycling & Circular Economy Platform

**Phân loại đúng – Tái chế xanh – Kết nối cộng đồng.**

GreenLoop là nền tảng kinh tế tuần hoàn ứng dụng AI nhận diện rác thải, kết nối người dân với đơn vị thu gom qua bản đồ, tích lũy Xu Xanh đổi voucher, chợ đồ cũ (Marketplace), cộng đồng xanh và trò chuyện thời gian thực.

---

## Kiến trúc hệ thống

- **Frontend Web (`frontend/`)**: React + TypeScript + Vite + Tailwind CSS + shadcn/ui-style components + Leaflet (OpenStreetMap).
- **Backend (`backend/`)**: Python FastAPI (Modular Monolith) + SQLAlchemy 2 + Alembic + Pydantic v2 + JWT + WebSocket.
- **AI Service (`ai_service/`)**: FastAPI microservice độc lập gồm 2 lớp:
  - **Lớp 1 – Vision Model**: Hỗ trợ YOLO (`ultralytics`) hoặc Vision Classification; kèm bộ phân tích Fallback thông minh (heuristic + tên file/màu sắc/đặc trưng ảnh) để test ngay khi chưa có weights.
  - **Lớp 2 – LLM + Verified Sorting Rules**: Hỗ trợ OpenAI/Gemini-compatible API qua `.env`, hoặc chế độ Fallback dựa 100% trên bộ quy tắc đã kiểm duyệt (`sorting_rules.json`).
- **Database**: Thiết kế chuẩn **MySQL 8 (InnoDB)** + Alembic migrations, hỗ trợ **SQLite local fallback** để chạy và kiểm thử nhanh trên máy phát triển chưa cài MySQL/Docker.

---

## Chạy nhanh trên máy Local (không cần Docker/MySQL)

### 1. Khởi chạy AI Service (cổng 8001)
```bash
cd ai_service
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
```

### 2. Khởi chạy Backend FastAPI (cổng 8000)
Mặc định khi không đặt `DATABASE_URL`, Backend dùng `sqlite:///./greenloop_local.db` và tự động seed dữ liệu mẫu (Admin, Collector đã xác minh, User mẫu, 9 vật liệu + hướng dẫn phân loại, 4 điểm thu gom tại Hà Nội/TP.HCM, phần thưởng voucher, sản phẩm Marketplace, bài viết cộng đồng).

```bash
cd backend
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
- Swagger API Docs: http://localhost:8000/docs

### 3. Khởi chạy Frontend React (cổng 5173)
```bash
cd frontend
npm install
npm run dev
```
- Web App: http://localhost:5173

---

## Chạy với Docker Compose + MySQL 8
```bash
cp .env.example .env
docker compose up --build
```

---

## Tài khoản Demo (được seed tự động)

| Vai trò | Email | Mật khẩu | Ghi chú |
|---|---|---|---|
| **Admin** | `admin@greenloop.vn` | `GreenLoop@123` | Quản trị toàn hệ thống |
| **Collector** | `collector@greenloop.vn` | `GreenLoop@123` | Đơn vị thu gom đã xác minh (`GreenPoint Hà Nội`) |
| **User** | `user@greenloop.vn` | `GreenLoop@123` | Người dùng mẫu (có sẵn Xu Xanh trong ví) |

---

## Chạy kiểm thử (Pytest)
```bash
cd backend
.venv\Scripts\pytest -v
```

---

## Tài liệu dự án (`docs/`)
- [SRS.md](docs/SRS.md) – Đặc tả yêu cầu chức năng & phi chức năng
- [USE_CASE.md](docs/USE_CASE.md) – Mô hình nghiệp vụ & đặc tả Use Case
- [ERD.md](docs/ERD.md) – Thiết kế cơ sở dữ liệu & ràng buộc toàn vẹn
- [API_SPEC.md](docs/API_SPEC.md) – Đặc tả REST API & WebSocket
- [TEST_CASES.md](docs/TEST_CASES.md) – Bộ kịch bản kiểm thử trọng yếu
