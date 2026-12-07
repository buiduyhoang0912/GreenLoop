# GreenLoop – Entity Relationship Diagram (ERD)

## Nguyên tắc thiết kế
- Engine chuẩn: **MySQL 8 (InnoDB)** (`utf8mb4_unicode_ci`), tương thích SQLAlchemy 2 cho SQLite local dev/test.
- Thời gian lưu chuẩn **UTC**, hiển thị múi giờ Việt Nam (`Asia/Ho_Chi_Minh`) ở tầng giao diện.
- Không xóa cứng giao dịch tài chính (`coin_transactions`, `recycling_transactions`, `reward_redemptions`).

## Các nhóm bảng (32 bảng cốt lõi)
- **Nhóm A – Tài khoản & phân quyền**: `users`, `roles`, `user_roles`, `collector_profiles`
- **Nhóm B – AI & phân loại rác**: `waste_categories`, `waste_materials`, `sorting_guides`, `ai_scans`, `scan_results`
- **Nhóm C – Điểm thu gom & tái chế**: `collection_points`, `collection_materials`, `collection_requests`, `collection_request_items`, `recycling_transactions`, `recycling_items`
- **Nhóm D – Ví xu & đổi thưởng**: `wallets`, `coin_transactions`, `rewards`, `reward_redemptions`
- **Nhóm E – Marketplace**: `product_categories`, `products`, `product_images`
- **Nhóm F – Cộng đồng**: `posts`, `post_images`, `comments`, `post_likes`
- **Nhóm G – Chat & thông báo**: `conversations`, `conversation_members`, `messages`, `notifications`
- **Nhóm H – Quản trị & kiểm duyệt**: `reports`, `audit_logs`

## Ràng buộc toàn vẹn trọng yếu (BR-01 → BR-12)
1. `users.email` là `UNIQUE`.
2. Mỗi User có đúng 1 `wallets` (`user_id UNIQUE`, `balance >= 0`).
3. `post_likes` có `UNIQUE(post_id, user_id)`.
4. `reward_redemptions.voucher_code` là `UNIQUE`.
5. `coin_transactions.idempotency_key` là `UNIQUE` — chống cộng xu trùng cho cùng một `recycling_transaction`.
6. Chỉ Collector có `verification_status = 'VERIFIED'` và sở hữu `collection_point` tương ứng mới được xác nhận khối lượng và hoàn tất giao dịch.
7. Chỉ thành viên trong `conversation_members` mới được đọc/gửi tin nhắn trong `conversations`.
