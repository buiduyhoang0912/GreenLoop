# GreenLoop – Test Cases trọng yếu (TC-01 → TC-15)

| ID | Chức năng | Tình huống kiểm thử | Kết quả mong đợi |
|---|---|---|---|
| TC-01 | Đăng ký | Email hợp lệ, mật khẩu mạnh | HTTP 201, tạo User + Role USER + Wallet = 0 |
| TC-02 | Đăng ký | Email đã tồn tại | HTTP 400/409, báo lỗi trùng email |
| TC-03 | AI Scan | Ảnh chai PET rõ | Nhận diện PET, trạng thái `COMPLETED`, có hướng dẫn |
| TC-04 | AI Scan | Ảnh mờ / confidence < 0.60 | Trạng thái `NEEDS_CONFIRMATION`, yêu cầu chụp lại/xác nhận |
| TC-05 | AI Scan | Ảnh pin / rác nguy hại | `is_hazardous = true`, ưu tiên cảnh báo an toàn |
| TC-06 | Map | Tìm điểm nhận PET trong bán kính | Chỉ trả điểm `VERIFIED` & `ACTIVE` có nhận PET |
| TC-07 | Collection | Tạo yêu cầu hợp lệ | Tạo `collection_requests` + `collection_request_items` trạng thái `PENDING` |
| TC-08 | Collection | Collector đã xác minh xác nhận cân | Lưu khối lượng thực tế, trạng thái `WEIGHT_CONFIRMED` |
| TC-09 | Wallet | Hoàn tất giao dịch hợp lệ | Chuyển `COMPLETED`, cộng xu 1 lần đúng bảng quy đổi |
| TC-10 | Wallet | Gửi lặp yêu cầu hoàn tất (Idempotency) | Không cộng xu lần 2 |
| TC-11 | Rewards | Đổi voucher khi không đủ xu | Từ chối HTTP 400, số dư giữ nguyên |
| TC-12 | Rewards | Đổi voucher đủ xu & còn số lượng | Trừ xu, giảm tồn kho, cấp `voucher_code` duy nhất |
| TC-13 | Marketplace | User B sửa sản phẩm của User A | HTTP 403 Forbidden |
| TC-14 | Chat | User ngoài hội thoại đọc/gửi tin nhắn | HTTP 403 Forbidden |
| TC-15 | Admin | User thường truy cập API Admin | HTTP 403 Forbidden |
