# GreenLoop – Software Requirements Specification (SRS)

## 1. Tổng quan hệ thống
- **Tên hệ thống**: GreenLoop – Smart Recycling & Circular Economy Platform
- **Kiến trúc**: Modular Monolith Backend (FastAPI + SQLAlchemy 2 + MySQL 8) + AI Microservice (Vision + LLM) + ReactJS TypeScript SPA + WebSocket Realtime.
- **Nhóm người dùng**: `Guest`, `User`, `Collector`, `Admin`.

## 2. Yêu cầu chức năng (FR-01 → FR-10)
- **FR-01 Authentication & Authorization**: Đăng ký, đăng nhập, refresh token, đăng xuất, quên/đặt lại mật khẩu, RBAC (`USER`, `COLLECTOR`, `ADMIN`), khóa/mở khóa tài khoản, cập nhật hồ sơ.
- **FR-02 AI Waste Recognition**: Upload ảnh, nhận diện vật liệu (hỗ trợ đa vật thể), hiển thị confidence (`>= 0.85`, `0.60–0.84`, `< 0.60`), hướng dẫn bằng LLM dựa trên quy tắc kiểm duyệt, cảnh báo rác nguy hại ưu tiên, xác nhận/chọn thủ công, lưu lịch sử, báo cáo kết quả sai.
- **FR-03 Waste Classification**: Danh mục rác, vật liệu (`PET`, `HDPE`, `PP`, `PAPER_CARTON`, `METAL`, `GLASS`, `ORGANIC`, `HAZARDOUS_BATTERY`, `MIXED_UNKNOWN`), hướng dẫn làm sạch, đóng gói, cảnh báo an toàn.
- **FR-04 Collection Points**: Bản đồ OpenStreetMap (Leaflet), tìm điểm gần nhất theo bán kính & loại vật liệu, xem chi tiết, đăng ký điểm mới (Collector), Admin duyệt điểm, cập nhật giờ hoạt động.
- **FR-05 Recycling Collection**: Tạo yêu cầu (`DROP_OFF` / `PICKUP`), Collector tiếp nhận/từ chối, xác nhận khối lượng thực tế theo từng vật liệu, hoàn tất giao dịch, hủy yêu cầu hợp lệ, kiểm tra chuyển trạng thái chặt chẽ (`PENDING` → `ACCEPTED`/`REJECTED`/`CANCELLED` → `SCHEDULED`/`RECEIVED` → `WEIGHT_CONFIRMED` → `COMPLETED` / `DISPUTED`).
- **FR-06 Wallet & Rewards**: Mỗi user một ví xu, số dư không âm, cộng xu tự động qua DB transaction + idempotency key khi hoàn tất giao dịch tái chế, lịch sử `EARN`/`REDEEM`/`ADJUST`/`REFUND`, đổi voucher nguyên tử (atomic).
- **FR-07 Marketplace**: Đăng bán đồ cũ, upload ảnh, sửa/ẩn/đánh dấu đã bán, tìm kiếm & lọc theo danh mục và giá, chat trực tiếp với người bán, báo cáo vi phạm (không tích hợp cổng thanh toán/vận chuyển ở giai đoạn 1).
- **FR-08 Green Community**: Đăng bài viết kèm ảnh, thích (unique mỗi user/bài), bình luận phân cấp (`parent_id`), báo cáo vi phạm, Admin kiểm duyệt.
- **FR-09 Chat & Notification**: Hội thoại 1-1 / gắn với sản phẩm, WebSocket realtime (xác thực JWT & kiểm tra thành viên hội thoại), thông báo tin nhắn mới, trạng thái giao dịch, nhận xu, đổi thưởng.
- **FR-10 Admin Dashboard**: Thống kê tài khoản & khối lượng rác tái chế, duyệt đơn vị thu gom & điểm thu gom, kiểm tra giao dịch, quản lý phần thưởng & hướng dẫn phân loại, xử lý báo cáo vi phạm.

## 3. Yêu cầu phi chức năng (NFR-01 → NFR-10)
- Hashing mật khẩu bằng `bcrypt`/`Argon2` (NFR-01).
- Phân quyền RBAC chặt chẽ tại Backend (NFR-02).
- AI Service có timeout, xử lý lỗi và ngưỡng tin cậy (NFR-04).
- Giao dịch xu và đổi voucher dùng database transaction & khóa bản ghi ví (NFR-06).
- Logging, xử lý exception tập trung và tài liệu Swagger `/docs` (NFR-08, NFR-10).
