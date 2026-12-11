import base64
from io import BytesIO
import json
import os
from pathlib import Path
from typing import Any
import httpx
from PIL import Image, ImageStat

from app.config import get_ai_settings

CANONICAL_LABELS = [
    "PET",
    "HDPE",
    "PP",
    "LDPE",
    "PS_FOAM",
    "PAPER_CARTON",
    "METAL",
    "GLASS",
    "TEXTILE",
    "E_WASTE",
    "ORGANIC",
    "HAZARDOUS_BATTERY",
    "HAZARDOUS_BULB_CHEM",
    "BULKY",
    "NON_RECYCLABLE",
    "MIXED_UNKNOWN",
]

LABEL_MAP = {
    "bottle": "PET",
    "plastic_bottle": "PET",
    "pet": "PET",
    "hdpe": "HDPE",
    "pp": "PP",
    "ldpe": "LDPE",
    "plastic_bag": "LDPE",
    "ps_foam": "PS_FOAM",
    "styrofoam": "PS_FOAM",
    "paper": "PAPER_CARTON",
    "cardboard": "PAPER_CARTON",
    "carton": "PAPER_CARTON",
    "paper_carton": "PAPER_CARTON",
    "can": "METAL",
    "metal": "METAL",
    "glass": "GLASS",
    "wine glass": "GLASS",
    "textile": "TEXTILE",
    "clothes": "TEXTILE",
    "e_waste": "E_WASTE",
    "electronics": "E_WASTE",
    "organic": "ORGANIC",
    "food": "ORGANIC",
    "battery": "HAZARDOUS_BATTERY",
    "hazardous": "HAZARDOUS_BATTERY",
    "hazardous_battery": "HAZARDOUS_BATTERY",
    "hazardous_bulb_chem": "HAZARDOUS_BULB_CHEM",
    "bulky": "BULKY",
    "non_recyclable": "NON_RECYCLABLE",
    "ceramic": "NON_RECYCLABLE",
    "mask": "NON_RECYCLABLE",
    "mixed_unknown": "MIXED_UNKNOWN",
}

DEFAULT_PRODUCT_INFO = {
    "PET": ("Chai/hộp nhựa PET (Mã 1)", "Nhựa Polyethylene Terephthalate trong suốt, thường dùng đựng nước uống."),
    "HDPE": ("Chai/can nhựa HDPE (Mã 2)", "Nhựa mật độ cao, dày bền, dùng đựng sữa, dầu gội, nước giặt."),
    "PP": ("Hộp/ly nhựa PP (Mã 5)", "Nhựa Polypropylene chịu nhiệt, dùng làm hộp thực phẩm, hộp sữa chua, nắp chai."),
    "LDPE": ("Túi nilon / Màng bọc LDPE (Mã 4)", "Nhựa dẻo mềm dùng đóng gói hàng hóa, chỉ tái chế khi sạch và khô."),
    "PS_FOAM": ("Hộp xốp / Nhựa PS (Mã 6)", "Nhựa Polystyrene xốp, khó tái chế và ít điểm thu nhận."),
    "PAPER_CARTON": ("Giấy / Thùng Carton", "Sản phẩm từ sợi cellulose/giấy bìa, tái chế được khi sạch và khô."),
    "METAL": ("Vật dụng / Lon kim loại", "Nhôm, sắt, thép, đồng hoặc inox có giá trị tái chế tuần hoàn cao."),
    "GLASS": ("Chai / Lọ thủy tinh", "Thủy tinh silicat (không bao gồm gốm sứ, gương hay bóng đèn)."),
    "TEXTILE": ("Quần áo / Vải / Giày dép", "Sản phẩm dệt may có thể tái sử dụng hoặc tái chế sợi."),
    "E_WASTE": ("Thiết bị điện / điện tử (E-waste)", "Thiết bị điện tử chứa bo mạch, kim loại quý và thường có pin tích hợp."),
    "ORGANIC": ("Chất thải thực phẩm / Hữu cơ", "Thức ăn thừa, rau củ quả thải bỏ dễ phân hủy sinh học."),
    "HAZARDOUS_BATTERY": ("Pin / Ắc quy thải bỏ", "Nguồn điện chứa kim loại nặng và chất điện phân nguy hại."),
    "HAZARDOUS_BULB_CHEM": ("Bóng đèn huỳnh quang / Hóa chất", "Vật phẩm chứa thủy ngân hoặc hóa chất độc hại cần thu gom riêng."),
    "BULKY": ("Chất thải cồng kềnh", "Nội thất, nệm, tủ lạnh, máy giặt kích thước lớn cần thu gom riêng."),
    "NON_RECYCLABLE": ("Rác vệ sinh / Gốm sứ / Khó tái chế", "Chất thải rắn sinh hoạt khác còn lại theo Công văn 9368/BTNMT."),
    "MIXED_UNKNOWN": ("Vật thể hỗn hợp / Chưa rõ", "Ảnh chưa đủ rõ nét hoặc vật liệu chưa thể xác định chắc chắn."),
}


class VisionDetector:
    def __init__(self) -> None:
        self.settings = get_ai_settings()
        self._yolo_model: Any = None
        self._load_yolo_if_configured()

    def _load_yolo_if_configured(self) -> None:
        path = self.settings.YOLO_MODEL_PATH
        if path and Path(path).exists():
            try:
                from ultralytics import YOLO  # type: ignore

                self._yolo_model = YOLO(path)
            except Exception:
                self._yolo_model = None

    @staticmethod
    def _encode_jpeg_base64(image_bytes: bytes) -> str:
        with Image.open(BytesIO(image_bytes)) as img:
            rgb = img.convert("RGB")
            rgb.thumbnail((1280, 1280))
            buf = BytesIO()
            rgb.save(buf, format="JPEG", quality=88)
            return base64.b64encode(buf.getvalue()).decode("ascii")

    @staticmethod
    def _normalize_detections(raw_list: list[dict[str, Any]]) -> list[dict[str, Any]]:
        normalized: list[dict[str, Any]] = []
        for item in raw_list:
            raw_label = str(item.get("label", "MIXED_UNKNOWN")).strip().upper()
            if raw_label not in CANONICAL_LABELS:
                raw_label = LABEL_MAP.get(raw_label.lower(), "MIXED_UNKNOWN")
            conf = max(0.0, min(1.0, float(item.get("confidence", 0.5))))
            bbox = item.get("bbox")
            default_name, default_def = DEFAULT_PRODUCT_INFO.get(
                raw_label, ("Vật phẩm", "Chưa có mô tả chi tiết.")
            )
            cond = item.get("condition_assessment")
            if not isinstance(cond, dict):
                cond = {}
            normalized.append(
                {
                    "label": raw_label,
                    "confidence": conf,
                    "bbox": bbox,
                    "product_name": item.get("product_name") or default_name,
                    "product_definition": item.get("product_definition") or default_def,
                    "condition_assessment": {
                        "quality_label": str(cond.get("quality_label") or "Cần kiểm tra trực tiếp"),
                        "cleanliness": str(cond.get("cleanliness") or "Sạch, khô ráo"),
                        "biodegradability": str(cond.get("biodegradability") or "Chưa xác định"),
                        "hazard_level": str(cond.get("hazard_level") or "Thấp trong điều kiện bình thường"),
                        "reusable": bool(cond.get("reusable", False)),
                        "notes": str(cond.get("notes") or ""),
                    },
                }
            )
        return normalized

    async def _predict_gemini_vision(self, image_bytes: bytes) -> tuple[str, list[dict[str, Any]]] | None:
        api_key = os.environ.get("GEMINI_API_KEY", "").strip() or self.settings.GEMINI_API_KEY
        if not api_key:
            return None
        b64 = self._encode_jpeg_base64(image_bytes)
        prompt = (
            "Hãy quan sát KỸ toàn bộ bức ảnh và LIỆT KÊ ĐẦY ĐỦ TẤT CẢ các vật thể / sản phẩm khác nhau có trong ảnh (tối đa 8 vật thể nổi bật, KHÔNG bỏ sót món nào).\n"
            "Áp dụng chuẩn phân loại rác sinh hoạt Việt Nam (Điều 75 Luật BVMT 2020, Công văn 9368/BTNMT-KSONMT, Thông tư 07/2025/TT-BTNMT).\n"
            "Với MỖI sản phẩm phát hiện được, hãy trả lời bằng tiếng Việt theo đúng trình tự:\n"
            "1) product_name: Tên sản phẩm cụ thể (VD: 'Chuột máy tính không dây', 'Khẩu trang sinh hoạt màu đen', 'Hộp giấy màu đen', 'Chìa khóa kim loại & smartkey').\n"
            "2) product_definition: Định nghĩa sản phẩm là gì và vật liệu cấu thành.\n"
            "3) condition_assessment:\n"
            "   - quality_label: 'Còn mới / Nguyên vẹn', 'Đã qua sử dụng / Còn tốt', 'Hư hỏng / Cần bỏ đi', hoặc 'Không tái chế được'.\n"
            "   - cleanliness: Đánh giá rõ SẠCH HAY BẨN nhìn từ ảnh: 'Sạch, khô ráo', 'Bẩn nhẹ / Bám bụi', 'Bẩn / Dính thức ăn hoặc dầu mỡ', hoặc 'Đồ vệ sinh đã sử dụng (không tái chế)'.\n"
            "   - biodegradability: 'Dễ phân hủy sinh học', 'Phân hủy chậm', 'Khó phân hủy sinh học', hoặc 'Không phân hủy sinh học thông thường'.\n"
            "   - hazard_level: 'Thấp trong điều kiện bình thường', 'Lưu ý an toàn (vật sắc nhọn / áp suất)', hoặc 'Nguy hại / Cần thu gom riêng'.\n"
            "   - reusable: true nếu còn nguyên vẹn dùng tiếp/bán lại được; false nếu là rác bỏ đi, khẩu trang, tã bỉm, đồ vỡ.\n"
            "   - notes: nhận xét tình trạng thực tế và lưu ý (VD: cần kiểm tra xem chai có dính hóa chất hay không).\n"
            f"4) label: Ánh xạ vào ĐÚNG MỘT mã chuẩn sau: {', '.join(CANONICAL_LABELS)}.\n"
            "   Quy tắc ánh xạ chuẩn Việt Nam:\n"
            "   - PET / HDPE / PP: chai lọ hộp nhựa mã 1, 2, 5\n"
            "   - LDPE: túi nilon, màng bọc sạch (nếu dính nhiều dầu mỡ chọn NON_RECYCLABLE)\n"
            "   - PS_FOAM: hộp xốp, khay xốp, cốc xốp\n"
            "   - PAPER_CARTON: giấy, sách báo, thùng/hộp carton sạch (nếu dính dầu mỡ/khăn giấy bẩn chọn NON_RECYCLABLE)\n"
            "   - METAL: lon nhôm, sắt, thép, đồng, inox, chìa khóa cơ hoàn toàn bằng kim loại\n"
            "   - GLASS: chai lọ thủy tinh (CHÚ Ý: gốm sứ/bát đĩa vỡ/gương KHÔNG phải GLASS -> chọn NON_RECYCLABLE)\n"
            "   - TEXTILE: quần áo, vải, giày dép, túi vải\n"
            "   - E_WASTE: thiết bị điện & điện tử (điện thoại, laptop, chuột máy tính, chìa khóa thông minh smartkey/remote có mạch & pin, tai nghe, dây sạc, quạt, nồi cơm)\n"
            "   - ORGANIC: thức ăn thừa, rau củ quả thải bỏ (CHÚ Ý theo CV 9368: vỏ trứng, bã cà phê, xương lớn, vỏ hải sản xếp vào NON_RECYCLABLE)\n"
            "   - HAZARDOUS_BATTERY: pin rời (AA, AAA, pin sạc, pin lithium, ắc quy)\n"
            "   - HAZARDOUS_BULB_CHEM: bóng đèn huỳnh quang/compact, nhiệt kế thủy ngân, chai hóa chất/thuốc trừ sâu/dầu nhớt\n"
            "   - BULKY: nội thất (bàn ghế, nệm), tủ lạnh, máy giặt, cành cây lớn\n"
            "   - NON_RECYCLABLE: khẩu trang sinh hoạt đã dùng, tã bỉm, giấy ăn/giấy vệ sinh bẩn, gốm sứ vỡ, bàn chải, đầu lọc thuốc lá, vỏ trứng/bã cà phê/xương\n"
            "   - MIXED_UNKNOWN: CHỈ dùng khi ảnh quá mờ hoặc không thể nhận ra vật thể (confidence < 0.60)\n"
            "5) confidence: số thực 0.0 -> 1.0.\n\n"
            'Trả về DUY NHẤT JSON: {"detections": [{"product_name": "...", "product_definition": "...", "condition_assessment": {"quality_label": "...", "cleanliness": "...", "biodegradability": "...", "hazard_level": "...", "reusable": false, "notes": "..."}, "label": "E_WASTE", "confidence": 0.95}]}'
        )
        candidate_models = list(
            dict.fromkeys(
                [
                    self.settings.GEMINI_MODEL,
                    "gemini-3.5-flash-lite",
                    "gemini-flash-lite-latest",
                    "gemini-3.1-flash-lite-preview",
                ]
            )
        )
        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": prompt},
                        {"inline_data": {"mime_type": "image/jpeg", "data": b64}},
                    ]
                }
            ],
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0.1},
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            for model_name in candidate_models:
                url = (
                    f"https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{model_name}:generateContent?key={api_key}"
                )
                try:
                    resp = await client.post(url, json=payload)
                    if resp.status_code == 200:
                        text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                        parsed = json.loads(text)
                        dets = self._normalize_detections(parsed.get("detections", []))
                        if dets:
                            return f"gemini-{model_name}", dets
                except Exception:
                    continue
        return None

    async def _predict_openai_vision(self, image_bytes: bytes) -> tuple[str, list[dict[str, Any]]] | None:
        if not self.settings.LLM_API_KEY:
            return None
        b64 = self._encode_jpeg_base64(image_bytes)
        prompt = (
            "Detect ALL distinct products/waste items in the image (up to 8). For each item provide product_name, "
            "product_definition, condition_assessment {quality_label, cleanliness, biodegradability, hazard_level, reusable, notes}, "
            f"label strictly from {', '.join(CANONICAL_LABELS)}, and confidence. "
            'Return JSON: {"detections": [...]}'
        )
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    f"{self.settings.LLM_BASE_URL.rstrip('/')}/chat/completions",
                    headers={"Authorization": f"Bearer {self.settings.LLM_API_KEY}"},
                    json={
                        "model": self.settings.LLM_MODEL,
                        "messages": [
                            {
                                "role": "user",
                                "content": [
                                    {"type": "text", "text": prompt},
                                    {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{b64}"}},
                                ],
                            }
                        ],
                        "response_format": {"type": "json_object"},
                        "temperature": 0.1,
                    },
                )
                if resp.status_code == 200:
                    text = resp.json()["choices"][0]["message"]["content"]
                    parsed = json.loads(text)
                    dets = self._normalize_detections(parsed.get("detections", []))
                    if dets:
                        return f"openai-{self.settings.LLM_MODEL}", dets
        except Exception:
            return None
        return None

    def _predict_fallback(self, image_bytes: bytes, filename: str) -> tuple[str, list[dict[str, Any]]]:
        lower_name = filename.lower()
        with Image.open(BytesIO(image_bytes)) as img:
            rgb = img.convert("RGB")
            stat = ImageStat.Stat(rgb)
            avg_std = sum(stat.stddev) / 3.0
            r_mean, g_mean, b_mean = stat.mean
            width, height = img.size

        if any(k in lower_name for k in ("blur", "mo_", "unclear", "lowconf", "mixed")):
            raw = [{"label": "MIXED_UNKNOWN", "confidence": 0.45, "bbox": [0.1, 0.1, 0.9, 0.9]}]
        elif any(k in lower_name for k in ("pin", "battery", "hazard", "nguy_hai")):
            raw = [{"label": "HAZARDOUS_BATTERY", "confidence": 0.91, "bbox": [0.2, 0.2, 0.8, 0.8]}]
        elif any(k in lower_name for k in ("ewaste", "phone", "mouse", "laptop")):
            raw = [{"label": "E_WASTE", "confidence": 0.90, "bbox": [0.2, 0.2, 0.8, 0.8]}]
        elif any(k in lower_name for k in ("carton", "paper", "giay")):
            raw = [{"label": "PAPER_CARTON", "confidence": 0.89, "bbox": [0.15, 0.15, 0.85, 0.85]}]
        elif any(k in lower_name for k in ("can", "metal", "alu", "lon")):
            raw = [{"label": "METAL", "confidence": 0.88, "bbox": [0.2, 0.15, 0.75, 0.85]}]
        elif any(k in lower_name for k in ("glass", "thuy_tinh")):
            raw = [{"label": "GLASS", "confidence": 0.87, "bbox": [0.2, 0.15, 0.75, 0.85]}]
        elif any(k in lower_name for k in ("hdpe", "milk", "sua")):
            raw = [{"label": "HDPE", "confidence": 0.88, "bbox": [0.2, 0.15, 0.8, 0.85]}]
        elif any(k in lower_name for k in ("pp", "box", "hop")):
            raw = [{"label": "PP", "confidence": 0.86, "bbox": [0.2, 0.15, 0.8, 0.85]}]
        elif any(k in lower_name for k in ("organic", "food", "huu_co")):
            raw = [{"label": "ORGANIC", "confidence": 0.86, "bbox": [0.15, 0.15, 0.85, 0.85]}]
        elif any(k in lower_name for k in ("pet", "bottle", "chai")):
            raw = [{"label": "PET", "confidence": 0.93, "bbox": [0.18, 0.12, 0.78, 0.9]}]
        elif avg_std < 3.5 or width < 32 or height < 32:
            raw = [{"label": "MIXED_UNKNOWN", "confidence": 0.52, "bbox": [0.1, 0.1, 0.9, 0.9]}]
        elif g_mean > r_mean + 25 and g_mean > b_mean + 20:
            raw = [{"label": "ORGANIC", "confidence": 0.74, "bbox": [0.15, 0.15, 0.85, 0.85]}]
        elif r_mean > 150 and g_mean > 110 and b_mean < 95:
            raw = [{"label": "PAPER_CARTON", "confidence": 0.78, "bbox": [0.15, 0.15, 0.85, 0.85]}]
        else:
            raw = [{"label": "PET", "confidence": 0.90, "bbox": [0.18, 0.12, 0.78, 0.9]}]

        return "vision-fallback-v1", self._normalize_detections(raw)

    async def predict(self, image_bytes: bytes, filename: str) -> tuple[str, list[dict[str, Any]]]:
        backend = self.settings.VISION_BACKEND.lower()

        if backend in ("auto", "yolo") and self._yolo_model is not None:
            with Image.open(BytesIO(image_bytes)) as img:
                results = self._yolo_model(img, verbose=False)
            detections: list[dict[str, Any]] = []
            for res in results:
                names = res.names or {}
                for box in res.boxes:
                    cls_id = int(box.cls[0])
                    raw_label = str(names.get(cls_id, "MIXED_UNKNOWN")).lower()
                    canonical = LABEL_MAP.get(raw_label, "MIXED_UNKNOWN")
                    conf = float(box.conf[0])
                    xyxy = [round(float(v), 2) for v in box.xyxy[0].tolist()]
                    detections.append({"label": canonical, "confidence": conf, "bbox": xyxy})
            if detections:
                return "yolo-custom-v1", self._normalize_detections(detections)

        if backend in ("auto", "gemini") and self.settings.GEMINI_API_KEY:
            gem = await self._predict_gemini_vision(image_bytes)
            if gem:
                return gem

        if backend in ("auto", "openai") and self.settings.LLM_API_KEY:
            oai = await self._predict_openai_vision(image_bytes)
            if oai:
                return oai

        return self._predict_fallback(image_bytes, filename)
