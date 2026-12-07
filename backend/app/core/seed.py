from datetime import datetime, timedelta, timezone
import json
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models import (
    CollectionMaterial,
    CollectionPoint,
    CollectorProfile,
    CoinTransaction,
    Post,
    Product,
    ProductCategory,
    ProductImage,
    Reward,
    Role,
    SortingGuide,
    User,
    UserRole,
    Wallet,
    WasteCategory,
    WasteMaterial,
)


def seed_initial_data(db: Session) -> None:
    # 1. Roles
    role_map: dict[str, Role] = {}
    for role_name in (
        "USER",
        "COLLECTOR",
        "ADMIN",
        "SUPER_ADMIN",
        "SYSTEM_ADMIN",
        "WASTE_MANAGER",
        "MODERATOR",
    ):
        role = db.execute(select(Role).where(Role.name == role_name)).scalar_one_or_none()
        if not role:
            role = Role(name=role_name)
            db.add(role)
            db.flush()
        role_map[role_name] = role

    # 2. Demo Users
    def ensure_user(
        email: str,
        full_name: str,
        roles: list[str],
        phone: str,
        initial_coins: int = 0,
    ) -> User:
        user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
        if not user:
            user = User(
                full_name=full_name,
                email=email,
                password_hash=hash_password("GreenLoop@123"),
                phone=phone,
                status="active",
            )
            db.add(user)
            db.flush()
            for r_name in roles:
                db.add(UserRole(user_id=user.id, role_id=role_map[r_name].id))
            wallet = Wallet(user_id=user.id, balance=initial_coins)
            db.add(wallet)
            db.flush()
            if initial_coins > 0:
                db.add(
                    CoinTransaction(
                        wallet_id=wallet.id,
                        transaction_type="ADJUST",
                        amount=initial_coins,
                        balance_before=0,
                        balance_after=initial_coins,
                        reference_type="SEED",
                        reference_id=user.id,
                        idempotency_key=f"seed-welcome-{user.id}",
                        description="Xu chào mừng thành viên mới GreenLoop",
                    )
                )
        return user

    admin_user = ensure_user("admin@greenloop.vn", "Quản trị viên GreenLoop", ["ADMIN", "USER"], "0900000001")
    collector_user = ensure_user(
        "collector@greenloop.vn", "Đơn vị Thu gom GreenPoint", ["COLLECTOR", "USER"], "0900000002"
    )
    demo_user = ensure_user(
        "user@greenloop.vn", "Nguyễn Minh An", ["USER"], "0900000003", initial_coins=250
    )

    if not db.execute(
        select(CollectorProfile).where(CollectorProfile.user_id == collector_user.id)
    ).scalar_one_or_none():
        db.add(
            CollectorProfile(
                user_id=collector_user.id,
                organization_name="GreenPoint Hà Nội",
                business_license="GP-HN-2026-001",
                description="Trạm thu gom và phân loại vật liệu tái chế đạt chuẩn GreenLoop.",
                verification_status="VERIFIED",
                verified_at=datetime.now(timezone.utc),
            )
        )

    # 3. Waste Categories, Materials & Verified Sorting Guides (aligned with Điều 75 Luật BVMT 2020 & CV 9368/BTNMT)
    categories_spec = [
        ("Nhựa tái chế", "Các loại nhựa phổ biến như PET, HDPE, PP, LDPE"),
        ("Giấy & Carton", "Thùng carton, giấy văn phòng, báo cũ"),
        ("Kim loại & Thủy tinh", "Lon nhôm, sắt thép, chai lọ thủy tinh"),
        ("Vải, Gỗ & Điện tử", "Quần áo tái sử dụng, đồ gỗ, thiết bị điện tử (E-waste)"),
        ("Hữu cơ", "Chất thải thực phẩm, rau củ quả dễ phân hủy"),
        ("Nguy hại & Hỗn hợp", "Pin, bóng đèn thủy ngân, hóa chất, cồng kềnh và rác khác còn lại"),
    ]
    cat_map: dict[str, WasteCategory] = {}
    for name, desc in categories_spec:
        cat = db.execute(select(WasteCategory).where(WasteCategory.name == name)).scalar_one_or_none()
        if not cat:
            cat = WasteCategory(name=name, description=desc, status="ACTIVE")
            db.add(cat)
            db.flush()
        cat_map[name] = cat

    materials_spec = [
        (
            "PET",
            "Nhựa PET (Số 1)",
            "Nhựa tái chế",
            "Chai nước suối, chai nước ngọt, hộp nhựa trong suốt ký hiệu số 1.",
            "RECYCLABLE",
            "SAFE",
            ["Đổ bỏ chất lỏng còn dư", "Súc nhẹ bằng nước nếu còn đường/sữa", "Bóp dẹp chai và vặn nắp lại"],
            "Súc sạch bên trong bằng nước, để ráo nước trước khi bỏ túi.",
            "Bóp dẹp để tiết kiệm thể tích, giữ khô ráo.",
            ["Nếu chai từng đựng hóa chất độc hại hoặc dầu nhớt thì KHÔNG bỏ vào nhóm tái chế."],
            "Mang tới điểm thu gom nhận nhựa PET.",
        ),
        (
            "HDPE",
            "Nhựa HDPE (Số 2)",
            "Nhựa tái chế",
            "Chai sữa, chai dầu gội, can nước giặt nhựa đục dày ký hiệu số 2.",
            "RECYCLABLE",
            "SAFE",
            ["Đổ hết dung dịch còn sót", "Súc sạch bọt xà phòng hoặc sữa", "Để khô hoàn toàn trước khi đóng gói"],
            "Rửa sạch bằng nước để tránh mùi và cặn hóa chất.",
            "Đóng nắp lại hoặc gom chung túi nhựa sạch.",
            ["Không tái chế can từng chứa hóa chất công nghiệp độc hại hoặc thuốc trừ sâu."],
            "Giao tại điểm thu gom nhựa HDPE.",
        ),
        (
            "PP",
            "Nhựa PP (Số 5)",
            "Nhựa tái chế",
            "Hộp đựng thực phẩm, hộp sữa chua, ly nhựa dẻo, nắp chai ký hiệu số 5.",
            "RECYCLABLE",
            "SAFE",
            ["Loại bỏ thức ăn thừa và dầu mỡ", "Rửa sạch hộp nhựa", "Xếp chồng gọn gàng"],
            "Rửa với nước rửa chén loãng nếu dính nhiều dầu mỡ.",
            "Xếp chồng các hộp khô ráo vào túi riêng.",
            [],
            "Gửi tại trạm thu gom nhựa PP.",
        ),
        (
            "LDPE",
            "Túi nilon / Nhựa LDPE (Số 4)",
            "Nhựa tái chế",
            "Túi nilon, màng bọc, túi đóng gói mềm sạch và khô ký hiệu số 4.",
            "CHECK_LOCAL",
            "SAFE",
            ["Kiểm tra túi có sạch và khô hay không", "Tháo nhãn giấy/băng keo", "Nếu dính dầu mỡ -> chuyển nhóm Rác khác còn lại"],
            "Chỉ tái chế khi túi sạch, khô ráo.",
            "Gấp gọn nhiều túi sạch vào chung 1 túi.",
            ["Không tự ý đốt túi nilon; túi bẩn không bỏ chung nhóm tái chế."],
            "Giao cho điểm thu nhận màng nhựa sạch nếu địa phương hỗ trợ.",
        ),
        (
            "PS_FOAM",
            "Hộp xốp / Nhựa PS (Số 6)",
            "Nguy hại & Hỗn hợp",
            "Hộp xốp đựng cơm, khay xốp, cốc xốp ký hiệu số 6 (khó tái chế).",
            "NON_RECYCLABLE",
            "CAUTION",
            ["Gạt bỏ thức ăn thừa", "Đóng gói vào túi rác sinh hoạt khác còn lại"],
            "Đổ bỏ đồ ăn thừa tránh mùi.",
            "Bọc gọn tránh vỡ vụn bay ra môi trường.",
            ["Không đốt hộp xốp vì sinh khí độc."],
            "Chuyển theo luồng chất thải rắn sinh hoạt khác còn lại.",
        ),
        (
            "PAPER_CARTON",
            "Giấy và Carton",
            "Giấy & Carton",
            "Thùng carton, giấy in, sách báo cũ, hộp giấy sạch.",
            "RECYCLABLE",
            "SAFE",
            ["Tháo băng keo nhựa và ghim kim loại lớn", "Gấp phẳng thùng carton", "Tách phần giấy dính dầu mỡ sang nhóm khác"],
            "Không rửa bằng nước; giữ khô ráo.",
            "Buộc thành bó phẳng, bảo quản nơi khô ráo.",
            ["Giấy dính dầu mỡ thức ăn hoặc giấy vệ sinh đã dùng không thể tái chế."],
            "Gửi tại điểm thu gom giấy & carton.",
        ),
        (
            "METAL",
            "Kim loại (Nhôm / Sắt / Inox)",
            "Kim loại & Thủy tinh",
            "Lon nước giải khát nhôm, hộp thiếc, đinh ốc, chìa khóa cơ kim loại.",
            "RECYCLABLE",
            "CAUTION",
            ["Tách bỏ các bộ phận nhựa hoặc linh kiện pin/mạch điện nếu có", "Nếu là lon/hộp thực phẩm: đổ hết chất lỏng, tráng sơ và để ráo", "Nếu là đồ kim loại khô (chìa khóa cơ, đinh ốc): chỉ cần lau khô sạch"],
            "Giữ khô ráo; chỉ tráng nước với lon hoặc hộp đựng thực phẩm.",
            "Bọc đầu sắc nhọn (nếu có) và để riêng theo nhóm kim loại.",
            ["Cẩn thận cạnh kim loại sắc (nắp hộp thiếc, đinh ốc); không rửa nước nếu có gắn mạch điện/pin."],
            "Giao tại điểm thu gom kim loại.",
        ),
        (
            "GLASS",
            "Thủy tinh",
            "Kim loại & Thủy tinh",
            "Chai lọ thủy tinh đựng đồ uống, gia vị (không gồm gốm sứ, gương, bóng đèn).",
            "RECYCLABLE",
            "CAUTION",
            ["Đổ hết chất lỏng và rửa sạch", "Tháo nắp kim loại/nhựa", "Không trộn gốm sứ hay bóng đèn vào thủy tinh"],
            "Súc sạch và để ráo nước.",
            "Bọc báo hoặc đặt trong thùng carton chắc chắn tránh va đập vỡ.",
            ["Với thủy tinh vỡ, bọc nhiều lớp giấy/carton và ghi cảnh báo sắc nhọn."],
            "Mang trực tiếp đến điểm thu gom có nhận thủy tinh.",
        ),
        (
            "TEXTILE",
            "Vải, Quần áo & Giày dép",
            "Vải, Gỗ & Điện tử",
            "Quần áo cũ, vải vụn, khăn rèm, túi vải, giày dép.",
            "RECYCLABLE",
            "SAFE",
            ["Phân loại đồ còn tốt để quyên góp hoặc bán lại", "Quần áo rách giữ khô ráo để tái chế sợi"],
            "Giặt sạch và phơi khô trước khi trao tặng/thu gom.",
            "Đóng gói gọn trong túi sạch tránh ẩm mốc.",
            [],
            "Đăng bán/tặng trên Chợ Đồ Cũ hoặc gửi điểm thu hồi vải.",
        ),
        (
            "E_WASTE",
            "Thiết bị điện & điện tử (E-waste)",
            "Vải, Gỗ & Điện tử",
            "Điện thoại, laptop, chuột máy tính, smartkey, bộ sạc, tai nghe, đồ gia dụng điện.",
            "CHECK_LOCAL",
            "HAZARDOUS",
            ["Ưu tiên sửa chữa hoặc bán lại nếu còn hoạt động tốt", "Xóa sạch dữ liệu cá nhân trước khi bàn giao", "Không tự tháo bo mạch hay chọc thủng pin tích hợp"],
            "Lau bụi khô bên ngoài; tuyệt đối không rửa nước.",
            "Bọc chống va đập, cách ly riêng nếu pin phồng.",
            ["CẢNH BÁO E-WASTE: Thường chứa pin Lithium-ion và kim loại nặng, không vứt vào thùng rác sinh hoạt thường."],
            "Giao cho điểm thu hồi thiết bị điện tử hoặc điểm thu gom pin chuyên dụng.",
        ),
        (
            "ORGANIC",
            "Chất thải thực phẩm / Hữu cơ",
            "Hữu cơ",
            "Thức ăn thừa, rau củ quả thải bỏ dễ phân hủy sinh học.",
            "CHECK_LOCAL",
            "SAFE",
            ["Tách bỏ bao bì nilon, tăm tre, dây buộc", "Chắt bớt nước thừa", "Ủ compost hoặc bỏ thùng chất thải thực phẩm"],
            "Không cần rửa; giữ tách biệt hoàn toàn với nhựa và giấy tái chế.",
            "Đựng trong thùng có nắp đậy kín.",
            ["Theo CV 9368/BTNMT, vỏ trứng, bã cà phê, xương lớn, vỏ hải sản xếp vào Chất thải khác còn lại."],
            "Ủ phân compost hoặc giao theo luồng chất thải thực phẩm.",
        ),
        (
            "HAZARDOUS_BATTERY",
            "Pin và Ắc quy",
            "Nguy hại & Hỗn hợp",
            "Pin tiểu AA/AAA, pin cúc áo, pin sạc, pin lithium, ắc quy.",
            "HAZARDOUS",
            "HAZARDOUS",
            ["Tuyệt đối KHÔNG vứt vào thùng rác sinh hoạt thường", "Dán băng keo cách điện hai đầu cực pin", "Bảo quản nơi khô mát, tránh va đập và nguồn nhiệt"],
            "Không rửa bằng nước; nếu pin rò rỉ hãy đeo găng tay và đặt vào hộp nhựa kín.",
            "Đựng trong hộp nhựa cứng có ghi nhãn 'RÁC NGUY HẠI - PIN'.",
            ["CẢNH BÁO NGUY HẠI: Pin chứa kim loại nặng và chất điện phân có nguy cơ cháy nổ hoặc ô nhiễm đất/nước."],
            "Bắt buộc giao tại điểm thu gom rác nguy hại / điểm thu hồi pin chuyên dụng.",
        ),
        (
            "HAZARDOUS_BULB_CHEM",
            "Bóng đèn & Hóa chất nguy hại",
            "Nguy hại & Hỗn hợp",
            "Bóng đèn huỳnh quang/compact, nhiệt kế thủy ngân, chai sơn/dung môi/thuốc trừ sâu.",
            "HAZARDOUS",
            "HAZARDOUS",
            ["Giữ nguyên nhãn cảnh báo, không đập vỡ bóng đèn", "Không đổ hóa chất xuống cống hay trộn lẫn nhau", "Không tự rửa bao bì hóa chất để tái chế"],
            "Không mở nắp hay súc rửa bao bì hóa chất nguy hại.",
            "Bọc chống va đập (bóng đèn) hoặc đậy kín đặt thẳng đứng (chai hóa chất).",
            ["CẢNH BÁO ĐỘC HẠI: Thủy ngân và dung môi gây ngộ độc; nếu bóng đèn vỡ cần thông gió phòng ngay."],
            "Chuyển giao cho đơn vị thu gom chất thải nguy hại chuyên biệt.",
        ),
        (
            "BULKY",
            "Chất thải cồng kềnh",
            "Nguy hại & Hỗn hợp",
            "Bàn ghế, nệm, tủ gỗ, tủ lạnh, máy giặt kích thước lớn.",
            "CHECK_LOCAL",
            "CAUTION",
            ["Ưu tiên bán/tặng lại nếu còn sử dụng được", "Không vứt tại điểm tập kết rác sinh hoạt thường"],
            "Làm sạch bụi nếu chuyển nhượng tái sử dụng.",
            "Đặt gọn chờ lịch thu gom cồng kềnh.",
            ["Thiết bị điện lạnh chứa gas lạnh cần thu hồi đúng kỹ thuật."],
            "Đăng ký dịch vụ thu gom chất thải cồng kềnh địa phương.",
        ),
        (
            "NON_RECYCLABLE",
            "Rác vệ sinh, Gốm sứ & Khác còn lại",
            "Nguy hại & Hỗn hợp",
            "Khẩu trang sinh hoạt đã dùng, tã bỉm, giấy ăn bẩn, gốm sứ vỡ, vỏ trứng, bã cà phê.",
            "NON_RECYCLABLE",
            "CAUTION",
            ["Đóng kín miệng túi (khẩu trang, rác vệ sinh)", "Bọc kỹ gốm sứ vỡ bằng nhiều lớp giấy/carton tránh sắc nhọn", "Không trộn gốm sứ vỡ vào thủy tinh tái chế"],
            "Giữ tách biệt với túi đồ tái chế sạch.",
            "Buộc chặt túi rác sinh hoạt khác.",
            ["Nếu là kim tiêm hoặc vật tư y tế nhiễm khuẩn, phải bỏ vào hộp chống đâm xuyên theo quy trình rác y tế."],
            "Chuyển theo luồng thu gom chất thải rắn sinh hoạt khác còn lại.",
        ),
        (
            "MIXED_UNKNOWN",
            "Rác hỗn hợp / Chưa xác định",
            "Nguy hại & Hỗn hợp",
            "Vật thể có nhiều vật liệu ghép hoặc độ tin cậy nhận diện chưa đủ cao.",
            "CHECK_LOCAL",
            "CAUTION",
            ["Kiểm tra ký hiệu tái chế (số 1–7) trên sản phẩm", "Tách riêng các bộ phận nếu có thể", "Chụp lại ảnh rõ nét hơn hoặc chọn thủ công đúng vật liệu"],
            "Làm sạch sơ bộ nếu có cặn thực phẩm trước khi kiểm tra lại.",
            "Không trộn chung vào lô nhựa/giấy sạch khi chưa xác định rõ.",
            ["Nếu nghi ngờ là hóa chất, pin hoặc thiết bị điện tử, hãy xử lý theo quy trình rác nguy hại."],
            "Xác nhận lại loại vật liệu hoặc liên hệ điểm thu gom để được hỗ trợ.",
        ),
    ]

    mat_map: dict[str, WasteMaterial] = {}
    for (
        code,
        name,
        cat_name,
        desc,
        rec_status,
        safety_level,
        steps,
        clean_inst,
        pack_inst,
        warnings,
        disposal,
    ) in materials_spec:
        mat = db.execute(select(WasteMaterial).where(WasteMaterial.material_code == code)).scalar_one_or_none()
        if not mat:
            mat = WasteMaterial(
                category_id=cat_map[cat_name].id,
                material_code=code,
                material_name=name,
                description=desc,
                recyclable_status=rec_status,
                safety_level=safety_level,
                status="ACTIVE",
            )
            db.add(mat)
            db.flush()
            db.add(
                SortingGuide(
                    material_id=mat.id,
                    preparation_steps=json.dumps(steps, ensure_ascii=False),
                    cleaning_instructions=clean_inst,
                    packaging_instructions=pack_inst,
                    safety_warnings=json.dumps(warnings, ensure_ascii=False),
                    disposal_method=disposal,
                    version=1,
                    is_active=True,
                )
            )
        elif code == "METAL":
            active_g = db.execute(
                select(SortingGuide).where(SortingGuide.material_id == mat.id, SortingGuide.is_active.is_(True))
            ).scalars().first()
            if active_g and "Ép nhẹ lon nhôm" in (active_g.preparation_steps or ""):
                active_g.preparation_steps = json.dumps(steps, ensure_ascii=False)
                active_g.cleaning_instructions = clean_inst
                active_g.packaging_instructions = pack_inst
                active_g.safety_warnings = json.dumps(warnings, ensure_ascii=False)
                active_g.disposal_method = disposal
        mat_map[code] = mat

    # 4. Collection Points (Hanoi & HCMC demo coordinates)
    points_spec = [
        (
            "Trạm Xanh GreenPoint Hoàn Kiếm",
            "Trần Quốc Bảo (Shop GreenPoint)",
            "25 Hàng Bài, Hoàn Kiếm, Hà Nội",
            21.0245,
            105.8527,
            "02438251234",
            "https://facebook.com/greenpointhoankiem",
            "Nhận thu mua phế liệu sạch, pin cũ & rác điện tử nhỏ. Có cân điện tử minh bạch.",
            {"Thứ 2 - Thứ 6": "08:00 - 18:00", "Thứ 7 - CN": "08:30 - 16:30"},
            "VERIFIED",
            [("PET", 15, 3000), ("HDPE", 18, 3500), ("PP", 14, 2500), ("PAPER_CARTON", 12, 2000), ("METAL", 25, 12000), ("HAZARDOUS_BATTERY", 30, 0)],
        ),
        (
            "Điểm Thu Gom Tuần Hoàn Cầu Giấy",
            "Nguyễn Lan Hương (Cửa hàng Tái Chế Xanh)",
            "144 Xuân Thủy, Cầu Giấy, Hà Nội",
            21.0369,
            105.7826,
            "02437681122",
            "https://facebook.com/tuanhoancaugiay",
            "Thu gom nhựa sạch, giấy carton, thủy tinh và hỗ trợ thu gom tận nhà khu vực Cầu Giấy - Nam Từ Liêm.",
            {"Thứ 2 - Thứ 7": "07:30 - 19:00"},
            "VERIFIED",
            [("PET", 15, 3200), ("PAPER_CARTON", 12, 2200), ("GLASS", 10, 1500), ("METAL", 24, 11500)],
        ),
        (
            "Trạm Tái Chế EcoHub Quận 1",
            "Lê Minh Trí (EcoHub Sài Gòn)",
            "45 Lê Lợi, Bến Nghé, Quận 1, TP. Hồ Chí Minh",
            10.7731,
            106.7012,
            "02838295566",
            "https://facebook.com/ecohubquan1",
            "Điểm tiếp nhận vật liệu tái chế & pin cũ trung tâm Quận 1, đổi Xu Xanh lấy quà ngay tại quầy.",
            {"Hàng ngày": "08:00 - 17:30"},
            "VERIFIED",
            [("PET", 16, 3200), ("HDPE", 18, 3500), ("GLASS", 12, 1800), ("HAZARDOUS_BATTERY", 35, 0)],
        ),
    ]
    existing_points = db.execute(select(CollectionPoint)).scalars().all()
    if not existing_points:
        for name, contact_name, addr, lat, lng, phone, fb_url, desc, hours, v_status, mats in points_spec:
            cp = CollectionPoint(
                collector_user_id=collector_user.id,
                name=name,
                contact_name=contact_name,
                address=addr,
                latitude=lat,
                longitude=lng,
                phone=phone,
                facebook_url=fb_url,
                description=desc,
                opening_hours_json=json.dumps(hours, ensure_ascii=False),
                service_radius_km=20.0,
                status="ACTIVE",
                verification_status=v_status,
            )
            db.add(cp)
            db.flush()
            for m_code, rate, price in mats:
                db.add(
                    CollectionMaterial(
                        collection_point_id=cp.id,
                        material_id=mat_map[m_code].id,
                        accepts_material=True,
                        indicative_price=float(price),
                        reward_rate=rate,
                        min_weight=0.2,
                        max_weight=500.0,
                    )
                )
    else:
        spec_by_name = {p[0]: p for p in points_spec}
        for cp in existing_points:
            if not cp.contact_name and cp.name in spec_by_name:
                _, contact_name, _, _, _, _, fb_url, desc, hours, _, _ = spec_by_name[cp.name]
                cp.contact_name = contact_name
                cp.facebook_url = fb_url
                cp.description = desc
                cp.opening_hours_json = json.dumps(hours, ensure_ascii=False)

    # 5. Rewards
    if not db.execute(select(Reward)).scalars().first():
        now = datetime.now(timezone.utc)
        rewards_spec = [
            ("Voucher Cà Phê Xanh 30.000đ", "Giảm 30.000đ khi mang ly cá nhân tại chuỗi đối tác Xanh.", 100, 50),
            ("Túi Vải Canvas GreenLoop", "Túi canvas tái sử dụng thân thiện môi trường.", 180, 30),
            ("Voucher Siêu Thị Hữu Cơ 50.000đ", "Áp dụng cho hóa đơn rau củ hữu cơ từ 150.000đ.", 250, 25),
            ("Bộ Ống Hút Tre Tự Nhiên", "Bộ 4 ống hút tre kèm cọ rửa và túi đựng.", 80, 100),
        ]
        for r_name, r_desc, cost, qty in rewards_spec:
            db.add(
                Reward(
                    name=r_name,
                    description=r_desc,
                    coin_cost=cost,
                    quantity_available=qty,
                    status="ACTIVE",
                    valid_from=now - timedelta(days=1),
                    valid_until=now + timedelta(days=180),
                )
            )

    # 6. Marketplace Categories & Sample Products
    p_cats = [
        ("Đồ gia dụng tái sử dụng", "Bình nước, hộp thủy tinh, dụng cụ nhà bếp còn mới"),
        ("Sách & Văn phòng phẩm", "Sách cũ, giáo trình, đồ học tập"),
        ("Thời trang & Phụ kiện", "Quần áo, túi xách second-hand chọn lọc"),
        ("Đồ điện tử & Phụ kiện", "Đèn bàn, bàn phím, phụ kiện công nghệ hoạt động tốt"),
    ]
    pcat_map: dict[str, ProductCategory] = {}
    for cname, cdesc in p_cats:
        pc = db.execute(select(ProductCategory).where(ProductCategory.name == cname)).scalar_one_or_none()
        if not pc:
            pc = ProductCategory(name=cname, description=cdesc)
            db.add(pc)
            db.flush()
        pcat_map[cname] = pc

    if not db.execute(select(Product)).scalars().first():
        samples = [
            (
                demo_user.id,
                pcat_map["Sách & Văn phòng phẩm"].id,
                "Bộ sách Kinh Tế Tuần Hoàn & Sống Xanh (3 cuốn)",
                "Sách đọc 1 lần, giữ gìn như mới, muốn nhượng lại cho bạn yêu môi trường.",
                120000,
                "LIKE_NEW",
                "Cầu Giấy, Hà Nội",
                "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600",
            ),
            (
                demo_user.id,
                pcat_map["Đồ gia dụng tái sử dụng"].id,
                "Bộ 4 hũ thủy tinh Lock&Glass 750ml",
                "Đã vệ sinh sạch sẽ, gioăng cao su kín, dùng trữ hạt và thực phẩm khô rất tốt.",
                95000,
                "GOOD",
                "Hoàn Kiếm, Hà Nội",
                "https://images.unsplash.com/photo-1584473457406-6240486418e9?w=600",
            ),
            (
                admin_user.id,
                pcat_map["Đồ điện tử & Phụ kiện"].id,
                "Đèn bàn LED tiết kiệm điện Xiaomi",
                "Hoạt động ổn định, chỉnh được 3 mức ánh sáng, phù hợp góc học tập.",
                180000,
                "GOOD",
                "Đống Đa, Hà Nội",
                "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=600",
            ),
        ]
        for seller_id, cat_id, title, desc, price, cond, addr, img in samples:
            p = Product(
                seller_id=seller_id,
                category_id=cat_id,
                title=title,
                description=desc,
                price=price,
                condition=cond,
                address=addr,
                status="AVAILABLE",
            )
            db.add(p)
            db.flush()
            db.add(ProductImage(product_id=p.id, image_url=img, display_order=0))

    # 7. Community Posts
    if not db.execute(select(Post)).scalars().first():
        db.add(
            Post(
                user_id=demo_user.id,
                content="Cuối tuần vừa rồi mình phân loại được 4.5kg chai PET và thùng carton mang ra Trạm GreenPoint Hoàn Kiếm, tích ngay 60 Xu Xanh đổi ly cà phê!",
                status="PUBLISHED",
            )
        )
        db.add(
            Post(
                user_id=collector_user.id,
                content="Mẹo nhỏ từ GreenPoint: Hãy dán băng keo 2 đầu cực pin trước khi mang đi thu gom để phòng tránh chập cháy nhé mọi người!",
                status="PUBLISHED",
            )
        )

    db.commit()
