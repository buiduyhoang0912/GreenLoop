import pytest
from starlette.websockets import WebSocketDisconnect

from tests.conftest import make_test_image


def _login(client, email: str, password: str = "GreenLoop@123") -> str:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["data"]["access_token"]


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_tc01_tc02_register_and_duplicate_email(client):
    # TC-01: Register valid user -> 201 + wallet balance 0
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Tran Test",
            "email": "trantest@greenloop.vn",
            "password": "Password123",
            "role": "USER",
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()["data"]
    assert data["user"]["email"] == "trantest@greenloop.vn"
    assert "USER" in data["user"]["roles"]
    token = data["access_token"]

    wallet_resp = client.get("/api/v1/wallet", headers=_auth_header(token))
    assert wallet_resp.status_code == 200
    assert wallet_resp.json()["data"]["balance"] == 0

    # TC-02: Duplicate email -> 409
    dup = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Tran Dup",
            "email": "trantest@greenloop.vn",
            "password": "Password123",
            "role": "USER",
        },
    )
    assert dup.status_code == 409
    assert dup.json()["success"] is False


def test_tc03_tc04_tc05_ai_scan_flows(client):
    token = _login(client, "user@greenloop.vn")

    # TC-03: Clear PET bottle
    resp_pet = client.post(
        "/api/v1/ai/scans",
        headers=_auth_header(token),
        files={"image": make_test_image("clear_pet_bottle.png")},
    )
    assert resp_pet.status_code == 201, resp_pet.text
    pet_data = resp_pet.json()["data"]
    assert pet_data["scan_status"] == "COMPLETED"
    assert pet_data["results"][0]["material_code"] == "PET"

    # TC-04: Blurry / low confidence -> NEEDS_CONFIRMATION
    resp_blur = client.post(
        "/api/v1/ai/scans",
        headers=_auth_header(token),
        files={"image": make_test_image("blur_unknown.png")},
    )
    assert resp_blur.status_code == 201, resp_blur.text
    blur_data = resp_blur.json()["data"]
    assert blur_data["scan_status"] == "NEEDS_CONFIRMATION"

    # User confirms manually
    confirm = client.post(
        f"/api/v1/ai/scans/{blur_data['id']}/confirm",
        headers=_auth_header(token),
        json={"material_code": "PAPER_CARTON"},
    )
    assert confirm.status_code == 200
    assert confirm.json()["data"]["scan_status"] == "COMPLETED"
    assert confirm.json()["data"]["results"][0]["user_confirmed"] is True

    # TC-05: Hazardous battery -> safety warning
    resp_haz = client.post(
        "/api/v1/ai/scans",
        headers=_auth_header(token),
        files={"image": make_test_image("old_battery_pin.png")},
    )
    assert resp_haz.status_code == 201, resp_haz.text
    haz_data = resp_haz.json()["data"]
    assert haz_data["results"][0]["is_hazardous"] is True
    assert len(haz_data["llm_guidance"]["safety_warnings"]) > 0


def test_tc06_map_nearby_collection_points(client):
    resp = client.get("/api/v1/collection-points/nearby?lat=21.0285&lng=105.8542&radius=15000&material=PET")
    assert resp.status_code == 200
    pts = resp.json()["data"]
    assert len(pts) >= 1
    assert all(p["verification_status"] == "VERIFIED" for p in pts)
    assert any(m["material_code"] == "PET" for m in pts[0]["materials"])

    addr_resp = client.get("/api/v1/collection-points/nearby-by-address?address=Cau+Giay,+Ha+Noi&material=PET")
    assert addr_resp.status_code == 200
    addr_data = addr_resp.json()["data"]
    assert addr_data["resolved_location"]["latitude"] > 20
    assert len(addr_data["points"]) >= 1
    assert addr_data["points"][0]["distance_km"] is not None


def test_tc07_to_tc12_recycling_wallet_and_rewards(client):
    user_token = _login(client, "user@greenloop.vn")
    collector_token = _login(client, "collector@greenloop.vn")

    # Initial wallet balance (seeded 250)
    w0 = client.get("/api/v1/wallet", headers=_auth_header(user_token)).json()["data"]["balance"]

    points = client.get("/api/v1/collection-points?material=PET").json()["data"]
    point_id = points[0]["id"]
    pet_mat = next(m for m in points[0]["materials"] if m["material_code"] == "PET")

    # TC-07: User uploads image and creates collection request
    up = client.post(
        "/api/v1/uploads/image",
        headers=_auth_header(user_token),
        files={"image": make_test_image("pet_batch.png")},
    )
    assert up.status_code == 201, up.text
    uploaded_url = up.json()["data"]["image_url"]

    req_resp = client.post(
        "/api/v1/collection-requests",
        headers=_auth_header(user_token),
        json={
            "collection_point_id": point_id,
            "delivery_method": "DROP_OFF",
            "image_url": uploaded_url,
            "estimated_note": "5 chai PET sach",
            "items": [{"material_id": pet_mat["material_id"], "estimated_weight": 2.0}],
        },
    )
    assert req_resp.status_code == 201, req_resp.text
    req_id = req_resp.json()["data"]["id"]
    assert req_resp.json()["data"]["status"] == "PENDING"
    assert req_resp.json()["data"]["image_url"] == uploaded_url

    # Collector accepts
    acc = client.patch(f"/api/v1/collector/requests/{req_id}/accept", headers=_auth_header(collector_token))
    assert acc.status_code == 200
    assert acc.json()["data"]["status"] == "ACCEPTED"

    # TC-08: Collector confirms weight (2.5 kg * rate)
    cw = client.post(
        f"/api/v1/collector/requests/{req_id}/confirm-weight",
        headers=_auth_header(collector_token),
        json={"items": [{"material_id": pet_mat["material_id"], "actual_weight": 2.5}]},
    )
    assert cw.status_code == 200, cw.text
    assert cw.json()["data"]["status"] == "WEIGHT_CONFIRMED"
    expected_coins = round(2.5 * pet_mat["reward_rate"])
    assert cw.json()["data"]["transaction"]["total_coins"] == expected_coins

    # TC-09: Collector completes -> coins credited once
    comp1 = client.post(f"/api/v1/collector/requests/{req_id}/complete", headers=_auth_header(collector_token))
    assert comp1.status_code == 200
    assert comp1.json()["data"]["status"] == "COMPLETED"

    w1 = client.get("/api/v1/wallet", headers=_auth_header(user_token)).json()["data"]["balance"]
    assert w1 == w0 + expected_coins

    # TC-10: Idempotency - calling complete again does NOT double-credit
    comp2 = client.post(f"/api/v1/collector/requests/{req_id}/complete", headers=_auth_header(collector_token))
    assert comp2.status_code == 200
    w2 = client.get("/api/v1/wallet", headers=_auth_header(user_token)).json()["data"]["balance"]
    assert w2 == w1

    # TC-11: New user with 0 coins cannot redeem reward
    fresh_reg = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Zero Coin", "email": "zerocoin@greenloop.vn", "password": "Password123"},
    )
    fresh_token = fresh_reg.json()["data"]["access_token"]
    rewards = client.get("/api/v1/rewards").json()["data"]
    reward_id = rewards[0]["id"]
    fail_redeem = client.post(f"/api/v1/rewards/{reward_id}/redeem", headers=_auth_header(fresh_token))
    assert fail_redeem.status_code == 400

    # TC-12: User with sufficient coins redeems reward successfully
    ok_redeem = client.post(f"/api/v1/rewards/{reward_id}/redeem", headers=_auth_header(user_token))
    assert ok_redeem.status_code == 200, ok_redeem.text
    assert ok_redeem.json()["data"]["voucher_code"].startswith("GL-")


def test_tc13_marketplace_ownership(client):
    owner_token = _login(client, "user@greenloop.vn")
    other_token = _login(client, "trantest@greenloop.vn", "Password123")

    cats = client.get("/api/v1/product-categories").json()["data"]

    # Missing required image, address, description, or non-positive price -> 422
    incomplete = client.post(
        "/api/v1/products",
        headers=_auth_header(owner_token),
        json={"category_id": cats[0]["id"], "title": "Thiếu ảnh & địa chỉ", "price": 50000},
    )
    assert incomplete.status_code == 422

    zero_price = client.post(
        "/api/v1/products",
        headers=_auth_header(owner_token),
        json={
            "category_id": cats[0]["id"],
            "title": "Bình nước giữ nhiệt cũ",
            "description": "Còn mới 90%, giữ nhiệt 8 tiếng",
            "price": 0,
            "condition": "GOOD",
            "address": "144 Xuân Thủy, Cầu Giấy, Hà Nội",
            "image_urls": ["/uploads/images/sample.png"],
        },
    )
    assert zero_price.status_code == 422

    # Valid listing with uploaded image, address, condition description, and price > 0
    up = client.post(
        "/api/v1/uploads/image",
        headers=_auth_header(owner_token),
        files={"image": make_test_image("bottle_sale.png")},
    )
    assert up.status_code == 201
    img_url = up.json()["data"]["image_url"]

    created = client.post(
        "/api/v1/products",
        headers=_auth_header(owner_token),
        json={
            "category_id": cats[0]["id"],
            "title": "Bình nước giữ nhiệt cũ",
            "description": "Đã dùng 2 tháng, giữ nóng lạnh tốt, không móp méo",
            "price": 50000,
            "condition": "GOOD",
            "address": "144 Xuân Thủy, Cầu Giấy, Hà Nội",
            "image_urls": [img_url],
        },
    )
    assert created.status_code == 201, created.text
    prod = created.json()["data"]
    assert len(prod["images"]) == 1
    assert prod["address"] == "144 Xuân Thủy, Cầu Giấy, Hà Nội"
    prod_id = prod["id"]

    # Instant search supports Vietnamese accent-insensitive + address matching + category filtering
    found = client.get("/api/v1/products", params={"q": "binh nuoc", "category_id": cats[0]["id"]})
    assert found.status_code == 200
    assert any(item["id"] == prod_id for item in found.json()["data"])

    cleared = client.get("/api/v1/products", params={"category_id": cats[0]["id"]})
    assert cleared.status_code == 200
    assert any(item["id"] == prod_id for item in cleared.json()["data"])

    # TC-13: Other user editing -> 403
    forbidden = client.patch(
        f"/api/v1/products/{prod_id}",
        headers=_auth_header(other_token),
        json={"title": "Hacked title"},
    )
    assert forbidden.status_code == 403


def test_tc14_chat_and_websocket_membership(client):
    user_a_token = _login(client, "user@greenloop.vn")
    user_b_token = _login(client, "collector@greenloop.vn")
    outsider_token = _login(client, "trantest@greenloop.vn", "Password123")

    collector_me = client.get("/api/v1/users/me", headers=_auth_header(user_b_token)).json()["data"]
    conv_resp = client.post(
        "/api/v1/conversations",
        headers=_auth_header(user_a_token),
        json={"recipient_id": collector_me["id"], "type": "DIRECT"},
    )
    assert conv_resp.status_code == 201
    conv_id = conv_resp.json()["data"]["id"]

    # Send message as A
    msg_resp = client.post(
        f"/api/v1/conversations/{conv_id}/messages",
        headers=_auth_header(user_a_token),
        json={"content": "Chào trạm thu gom!"},
    )
    assert msg_resp.status_code == 201

    # TC-14: Outsider accessing REST messages -> 403
    outsider_get = client.get(f"/api/v1/conversations/{conv_id}/messages", headers=_auth_header(outsider_token))
    assert outsider_get.status_code == 403

    # Outsider connecting via WebSocket -> rejected (1008)
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/api/v1/ws/conversations/{conv_id}?token={outsider_token}"):
            pass

    # Member connecting via WebSocket -> accepted & can send
    with client.websocket_connect(f"/api/v1/ws/conversations/{conv_id}?token={user_b_token}") as ws:
        ws.send_json({"content": "Xin chào từ WebSocket!"})
        received = ws.receive_json()
        assert received["event"] == "new_message"
        assert received["data"]["content"] == "Xin chào từ WebSocket!"


def test_tc15_admin_rbac(client):
    user_token = _login(client, "user@greenloop.vn")
    admin_token = _login(client, "admin@greenloop.vn")

    # TC-15: Normal user -> 403
    denied = client.get("/api/v1/admin/dashboard", headers=_auth_header(user_token))
    assert denied.status_code == 403

    # Admin -> 200
    allowed = client.get("/api/v1/admin/dashboard", headers=_auth_header(admin_token))
    assert allowed.status_code == 200
    assert allowed.json()["data"]["total_users"] >= 3

    # Verify extended 12-module Admin endpoints & Audit Log
    for path in (
        "/api/v1/admin/analytics",
        "/api/v1/admin/recycler-performance",
        "/api/v1/admin/waste-materials",
        "/api/v1/admin/waste-intelligence",
        "/api/v1/admin/ai-scans",
        "/api/v1/admin/collection-requests",
        "/api/v1/admin/coin-overview",
        "/api/v1/admin/settings",
        "/api/v1/admin/audit-logs",
    ):
        r = client.get(path, headers=_auth_header(admin_token))
        assert r.status_code == 200, f"{path} failed: {r.text}"

    # Broadcast notification + update settings writes AuditLog
    bc = client.post(
        "/api/v1/admin/notifications/broadcast",
        headers=_auth_header(admin_token),
        json={"target_group": "USER", "title": "Chiến dịch tái chế", "content": "Tuần lễ thu gom nhựa PET"},
    )
    assert bc.status_code == 200
    assert bc.json()["data"]["sent_count"] >= 1

    st = client.patch(
        "/api/v1/admin/settings",
        headers=_auth_header(admin_token),
        json={"ai_high_threshold": 92},
    )
    assert st.status_code == 200
    assert st.json()["data"]["ai_high_threshold"] == 92

    logs = client.get("/api/v1/admin/audit-logs", headers=_auth_header(admin_token))
    assert logs.status_code == 200
    assert any(item["action"] == "BROADCAST_NOTIFICATION" for item in logs.json()["data"])

    # Locking a user requires a reason & sends Notification to user
    target_user = client.get("/api/v1/users/me", headers=_auth_header(user_token)).json()["data"]
    no_reason_lock = client.patch(
        f"/api/v1/admin/users/{target_user['id']}/status",
        headers=_auth_header(admin_token),
        json={"status": "locked"},
    )
    assert no_reason_lock.status_code == 400

    with_reason_lock = client.patch(
        f"/api/v1/admin/users/{target_user['id']}/status",
        headers=_auth_header(admin_token),
        json={"status": "locked", "reason": "Tài khoản vi phạm spam nội dung"},
    )
    assert with_reason_lock.status_code == 200
    # Unlock back so subsequent tests using user@greenloop.vn keep working
    unlock = client.patch(
        f"/api/v1/admin/users/{target_user['id']}/status",
        headers=_auth_header(admin_token),
        json={"status": "active", "reason": "Đã xác minh lại"},
    )
    assert unlock.status_code == 200
    user_notifs = client.get("/api/v1/notifications", headers=_auth_header(user_token)).json()["data"]
    assert any("spam nội dung" in n["content"] for n in user_notifs)

    # Admin hiding/rejecting marketplace listing requires reason & notifies seller
    prods = client.get("/api/v1/admin/products", headers=_auth_header(admin_token)).json()["data"]
    if prods:
        pid = prods[0]["id"]
        no_reason_hide = client.patch(
            f"/api/v1/admin/products/{pid}/status",
            headers=_auth_header(admin_token),
            json={"status": "REJECTED"},
        )
        assert no_reason_hide.status_code == 400
        with_reason_hide = client.patch(
            f"/api/v1/admin/products/{pid}/status",
            headers=_auth_header(admin_token),
            json={"status": "HIDDEN", "reason": "Hình ảnh chưa rõ tình trạng thực tế"},
        )
        assert with_reason_hide.status_code == 200
        seller_notifs = client.get("/api/v1/notifications", headers=_auth_header(user_token)).json()["data"]
        assert any("Hình ảnh chưa rõ tình trạng thực tế" in n["content"] for n in seller_notifs)


def test_community_media_reactions_and_nested_replies(client):
    user_token = _login(client, "user@greenloop.vn")
    collector_token = _login(client, "collector@greenloop.vn")

    # Upload an image via /uploads/media
    up_img = client.post(
        "/api/v1/uploads/media",
        headers=_auth_header(user_token),
        files={"file": make_test_image("green_post.png")},
    )
    assert up_img.status_code == 201, up_img.text
    img_media = up_img.json()["data"]
    assert img_media["media_type"] == "IMAGE"

    # Upload a small mp4 video via /uploads/media
    up_vid = client.post(
        "/api/v1/uploads/media",
        headers=_auth_header(user_token),
        files={"file": ("clip.mp4", b"\x00\x00\x00\x18ftypmp42", "video/mp4")},
    )
    assert up_vid.status_code == 201, up_vid.text
    vid_media = up_vid.json()["data"]
    assert vid_media["media_type"] == "VIDEO"

    # Create post with both image and video
    post_resp = client.post(
        "/api/v1/posts",
        headers=_auth_header(user_token),
        json={"content": "Video & ảnh phân loại tại nhà", "media_items": [img_media, vid_media]},
    )
    assert post_resp.status_code == 201, post_resp.text
    post_id = post_resp.json()["data"]["id"]
    assert len(post_resp.json()["data"]["media"]) == 2

    # React to post (LOVE)
    react_post = client.post(
        f"/api/v1/posts/{post_id}/like",
        headers=_auth_header(collector_token),
        json={"reaction_type": "LOVE"},
    )
    assert react_post.status_code == 200
    assert react_post.json()["data"]["my_reaction"] == "LOVE"
    assert react_post.json()["data"]["reactions_summary"]["LOVE"] == 1

    # Top-level comment by collector
    c1 = client.post(
        f"/api/v1/posts/{post_id}/comments",
        headers=_auth_header(collector_token),
        json={"content": "Tuyệt vời quá bạn ơi!"},
    )
    assert c1.status_code == 201
    c1_id = c1.json()["data"]["id"]

    # Reply to comment by user
    c2 = client.post(
        f"/api/v1/posts/{post_id}/comments",
        headers=_auth_header(user_token),
        json={"content": "Cảm ơn trạm đã hỗ trợ!", "parent_id": c1_id},
    )
    assert c2.status_code == 201
    assert c2.json()["data"]["parent_id"] == c1_id

    # React to comment
    rc = client.post(
        f"/api/v1/comments/{c1_id}/react",
        headers=_auth_header(user_token),
        json={"reaction_type": "GREEN"},
    )
    assert rc.status_code == 200
    assert rc.json()["data"]["my_reaction"] == "GREEN"
    assert rc.json()["data"]["likes_count"] == 1

    # Verify user received notifications for comment & reply, and can mark all read
    notifs = client.get("/api/v1/notifications", headers=_auth_header(user_token))
    assert notifs.status_code == 200
    assert len(notifs.json()["data"]) >= 1
    read_all = client.patch("/api/v1/notifications/read-all", headers=_auth_header(user_token))
    assert read_all.status_code == 200


def test_profile_avatar_and_change_password(client):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Profile User",
            "email": "profile_user@greenloop.vn",
            "password": "OldPassword1",
            "phone": "0900111222",
            "role": "USER",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["data"]["access_token"]

    # Upload avatar image and update profile
    up = client.post(
        "/api/v1/uploads/image",
        headers=_auth_header(token),
        files={"image": make_test_image("avatar.png")},
    )
    assert up.status_code == 201
    avatar_url = up.json()["data"]["image_url"]

    patch_resp = client.patch(
        "/api/v1/users/me",
        headers=_auth_header(token),
        json={"full_name": "Profile User Updated", "phone": "0988777666", "avatar_url": avatar_url},
    )
    assert patch_resp.status_code == 200
    updated = patch_resp.json()["data"]
    assert updated["full_name"] == "Profile User Updated"
    assert updated["avatar_url"] == avatar_url

    # Wrong current password -> 400
    wrong_pw = client.post(
        "/api/v1/users/me/change-password",
        headers=_auth_header(token),
        json={"current_password": "WrongPassword", "new_password": "NewPassword2"},
    )
    assert wrong_pw.status_code == 400

    # Valid change password -> 200 & can login with new password
    ok_pw = client.post(
        "/api/v1/users/me/change-password",
        headers=_auth_header(token),
        json={"current_password": "OldPassword1", "new_password": "NewPassword2"},
    )
    assert ok_pw.status_code == 200

    new_token = _login(client, "profile_user@greenloop.vn", "NewPassword2")
    assert len(new_token) > 10


def test_forgot_and_reset_password(client):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Forgot User",
            "email": "forgot_user@greenloop.vn",
            "password": "InitialPassword1",
            "phone": "0912345678",
            "role": "USER",
        },
    )
    assert reg.status_code == 201

    # Unknown email returns reset_token=None and preview_otp=None cleanly
    unknown = client.post(
        "/api/v1/auth/forgot-password",
        json={"channel": "EMAIL", "email": "nobody@greenloop.vn"},
    )
    assert unknown.status_code == 200
    assert unknown.json()["data"]["reset_token"] is None
    assert unknown.json()["data"]["preview_otp"] is None

    # 1) Email channel issues 6-digit OTP + dev preview & reset token
    forgot_email = client.post(
        "/api/v1/auth/forgot-password",
        json={"channel": "EMAIL", "email": "forgot_user@greenloop.vn"},
    )
    assert forgot_email.status_code == 200
    email_data = forgot_email.json()["data"]
    assert email_data["channel"] == "EMAIL"
    assert email_data["preview_otp"] and len(email_data["preview_otp"]) == 6
    assert email_data["reset_token"]

    # Wrong OTP is rejected
    wrong_otp = client.post(
        "/api/v1/auth/reset-password",
        json={
            "channel": "EMAIL",
            "identifier": "forgot_user@greenloop.vn",
            "otp_code": "000000" if email_data["preview_otp"] != "000000" else "999999",
            "new_password": "RecoveredPassword2",
        },
    )
    assert wrong_otp.status_code == 400

    # Correct Email OTP resets password
    reset_email = client.post(
        "/api/v1/auth/reset-password",
        json={
            "channel": "EMAIL",
            "identifier": "forgot_user@greenloop.vn",
            "otp_code": email_data["preview_otp"],
            "new_password": "RecoveredPassword2",
        },
    )
    assert reset_email.status_code == 200

    # Reusing the same OTP fails
    reused_otp = client.post(
        "/api/v1/auth/reset-password",
        json={
            "channel": "EMAIL",
            "identifier": "forgot_user@greenloop.vn",
            "otp_code": email_data["preview_otp"],
            "new_password": "AnotherPassword3",
        },
    )
    assert reused_otp.status_code == 400

    # 2) Phone channel (+84 normalized) issues 6-digit OTP & resets password
    forgot_phone = client.post(
        "/api/v1/auth/forgot-password",
        json={"channel": "PHONE", "phone": "+84912345678"},
    )
    assert forgot_phone.status_code == 200
    phone_data = forgot_phone.json()["data"]
    assert phone_data["channel"] == "PHONE"
    assert phone_data["preview_otp"] and len(phone_data["preview_otp"]) == 6

    reset_phone = client.post(
        "/api/v1/auth/reset-password",
        json={
            "channel": "PHONE",
            "identifier": "0912 345 678",
            "otp_code": phone_data["preview_otp"],
            "new_password": "PhonePassword3",
        },
    )
    assert reset_phone.status_code == 200

    # User can log in with the final recovered password and sees SYSTEM notification
    token = _login(client, "forgot_user@greenloop.vn", "PhonePassword3")
    notifs = client.get("/api/v1/notifications", headers=_auth_header(token)).json()["data"]
    assert any(n["type"] == "SYSTEM" and "khôi phục" in n["title"].lower() for n in notifs)
