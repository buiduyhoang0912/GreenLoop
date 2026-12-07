import json
from typing import Any, Optional


def build_sorting_prompt(
    material_code: str,
    confidence: float,
    verified_rule: dict[str, Any],
    product_name: Optional[str] = None,
    product_definition: Optional[str] = None,
    condition_assessment: Optional[dict[str, Any]] = None,
) -> str:
    return (
        "Bạn là trợ lý phân loại rác GreenLoop tuân thủ Điều 75 Luật Bảo vệ môi trường 2020, "
        "Công văn 9368/BTNMT-KSONMT và Thông tư 07/2025/TT-BTNMT tại Việt Nam.\n"
        "Hãy trả lời hoàn toàn bằng tiếng Việt theo đúng trình tự:\n"
        "1) Sản phẩm là gì (`product_name`)\n"
        "2) Định nghĩa & cấu tạo vật liệu (`product_definition`)\n"
        "3) Đánh giá chất lượng, tình trạng SẠCH/BẨN, khả năng phân hủy & mức độ nguy cơ (`condition_assessment`)\n"
        "4) Phân loại 3 tầng (Nhóm 1/2/3 & mã con) + hướng dẫn xử lý ĐÚNG VỚI CHÍNH SẢN PHẨM ĐÓ.\n\n"
        "QUY TẮC BẮT BUỘC KHI VIẾT HƯỚNG DẪN (`sorting_steps`, `safety_warnings`, `preparation_tips`, `collection_advice`):\n"
        "- Mọi bước làm sạch, đóng gói và cảnh báo an toàn PHẢI ĐÚNG VỚI ĐẶC THÙ CỦA CHÍNH SẢN PHẨM CỤ THỂ (`product_name`) và tình trạng thực tế của nó (`cleanliness`).\n"
        "- TUYỆT ĐỐI KHÔNG sao chép máy móc bước của vật phẩm khác trong nhóm (ví dụ: KHÔNG khuyên 'đổ hết nước / tráng nước / ép lon nhôm / gập mép hộp thiếc' cho chìa khóa, smartkey, dao kéo hay đồ điện tử; KHÔNG khuyên 'rửa nước' cho giấy, pin hay thiết bị điện tử).\n"
        "- Nếu sản phẩm là vật ghép có cả kim loại và linh kiện điện tử/pin (như smartkey, chuột không dây), PHẢI hướng dẫn tách riêng phần cơ học sạch (nếu tháo được an toàn) và phần chứa pin/mạch điện (thu hồi như E-waste/Pin), không được rửa nước phần điện tử.\n"
        "- Nếu sản phẩm đang sạch và khô (`Sạch, khô ráo`), không bắt người dùng rửa lại bằng nước vô lý.\n"
        "- Với rác nguy hại hoặc E-waste (pin, bóng đèn, hóa chất, thiết bị có pin), luôn giữ cảnh báo an toàn nghiêm ngặt từ quy tắc.\n"
        "- KHÔNG quyết định số xu thưởng.\n\n"
        f"Sản phẩm cần tư vấn: {product_name or material_code}\n"
        f"Định nghĩa & cấu tạo: {product_definition or ''}\n"
        f"Tình trạng quan sát được: {json.dumps(condition_assessment or {}, ensure_ascii=False)}\n"
        f"Mã vật liệu: {material_code} (confidence={confidence:.2f})\n"
        f"Thông tin pháp lý & quy tắc chuẩn của nhóm:\n{json.dumps(verified_rule, ensure_ascii=False, indent=2)}\n\n"
        "Trả về DUY NHẤT một JSON object đúng schema sau:\n"
        "{\n"
        '  "product_name": "...",\n'
        '  "product_definition": "...",\n'
        '  "legal_group": "...",\n'
        '  "sub_group_code": "...",\n'
        '  "sub_group_name": "...",\n'
        '  "biodegradability": "...",\n'
        '  "hazard_level": "...",\n'
        '  "condition_assessment": {"quality_label": "...", "cleanliness": "...", "biodegradability": "...", "hazard_level": "...", "reusable": false, "notes": "..."},\n'
        '  "material_name": "...",\n'
        '  "classification": "RECYCLABLE | HAZARDOUS | CHECK_LOCAL | NON_RECYCLABLE",\n'
        '  "summary": "...",\n'
        '  "sorting_steps": ["..."],\n'
        '  "safety_warnings": ["..."],\n'
        '  "preparation_tips": ["..."],\n'
        '  "collection_advice": "..."\n'
        "}"
    )
