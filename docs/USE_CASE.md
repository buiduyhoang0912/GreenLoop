# GreenLoop – Use Case Specification

## Actor
- **Guest**: Đăng ký, đăng nhập, xem điểm thu gom & danh mục rác công khai.
- **User**: AI Scan, tìm điểm thu gom, tạo yêu cầu giao rác, xem ví & đổi voucher, đăng bán/mua trên Marketplace, đăng bài & tương tác Community, Chat.
- **Collector**: Đăng ký/quản lý điểm thu gom, tiếp nhận yêu cầu, xác nhận khối lượng thực tế, hoàn tất giao dịch tái chế.
- **Admin**: Duyệt Collector & điểm thu gom, quản lý người dùng, phần thưởng, hướng dẫn phân loại, kiểm duyệt nội dung & báo cáo.

## Danh sách Use Case chính (UC-01 → UC-15)
1. **UC-01 / UC-02**: Đăng ký & Đăng nhập tài khoản (JWT Access + Refresh Token).
2. **UC-03**: Nhận diện rác bằng AI — Upload ảnh -> Backend kiểm tra file -> AI Vision nhận diện nhãn & confidence -> Tra cứu Sorting Rules -> LLM sinh hướng dẫn JSON -> Backend kiểm tra & lưu `ai_scans` + `scan_results`. Ngoại lệ: ảnh lỗi (E1), không thấy vật thể (E2), confidence thấp `< 0.60` hoặc `0.60–0.84` (E3), lỗi AI Service (E4), rác nguy hại hiển thị cảnh báo ưu tiên (E5).
3. **UC-04**: Xem hướng dẫn phân loại theo danh mục/vật liệu.
4. **UC-05**: Tìm điểm thu gom trên bản đồ (lọc theo bán kính & vật liệu, chỉ hiển thị điểm `VERIFIED` và `ACTIVE`).
5. **UC-06**: Tạo yêu cầu giao rác (`DROP_OFF` hoặc `PICKUP` kèm địa chỉ/khung giờ).
6. **UC-07 / UC-08 / UC-09**: Collector tiếp nhận yêu cầu -> xác nhận khối lượng thực tế từng vật liệu -> hoàn tất giao dịch -> Backend tính xu, ghi `recycling_transactions`, `recycling_items`, `coin_transactions`, cập nhật `wallets` trong 1 DB transaction (idempotent).
7. **UC-10**: Đổi xu lấy voucher (kiểm tra số dư + số lượng voucher, khóa bản ghi, trừ xu, giảm tồn kho, cấp mã voucher duy nhất, rollback nếu lỗi).
8. **UC-11 / UC-12**: Đăng bán sản phẩm cũ & Chat WebSocket với người bán.
9. **UC-13**: Đăng bài cộng đồng, thích & bình luận.
10. **UC-14 / UC-15**: Quản lý điểm thu gom (Collector) & Quản trị hệ thống (Admin).
