import asyncio
import json
from pathlib import Path
from typing import Any, Optional
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
import httpx
from pydantic import BaseModel

from app.config import get_ai_settings
from app.detection.vision import VisionDetector
from app.llm.advisor import SortingAdvisor
from app.models.schemas import AnalyzeResponse, DetectionBox

RULES_PATH = Path(__file__).parent / "rules" / "sorting_rules.json"
DEFAULT_RULES: dict[str, dict[str, Any]] = json.loads(RULES_PATH.read_text(encoding="utf-8"))

app = FastAPI(title="GreenLoop AI Service", version="1.0.0")
detector = VisionDetector()
advisor = SortingAdvisor()


@app.get("/health")
def health():
    return {"status": "ok", "service": "greenloop-ai"}


@app.post("/v1/analyze", response_model=AnalyzeResponse)
async def analyze_waste(
    image: UploadFile = File(...),
    rules_json: Optional[str] = Form(default=None),
):
    raw_bytes = await image.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Empty image")

    rules_map = {k: dict(v) for k, v in DEFAULT_RULES.items()}
    if rules_json:
        try:
            loaded = json.loads(rules_json)
            if isinstance(loaded, dict):
                for code, val in loaded.items():
                    if isinstance(val, dict):
                        base = dict(rules_map.get(code, {}))
                        # Preserve rich Vietnam 3-tier metadata from DEFAULT_RULES if DB omitted it
                        for key, v in val.items():
                            if v not in (None, "", []):
                                base[key] = v
                        rules_map[code] = base
        except json.JSONDecodeError:
            pass

    model_version, raw_detections = await detector.predict(raw_bytes, image.filename or "upload.jpg")
    detections = [DetectionBox(**d) for d in raw_detections]

    if detections:
        async def _build_guidance(det: DetectionBox):
            rule = rules_map.get(det.label) or DEFAULT_RULES.get(det.label) or DEFAULT_RULES["MIXED_UNKNOWN"]
            return await advisor.generate_guidance(
                det.label,
                det.confidence,
                rule,
                product_name=det.product_name,
                product_definition=det.product_definition,
                condition_assessment=det.condition_assessment.model_dump()
                if det.condition_assessment
                else None,
            )

        guidances = await asyncio.gather(*[_build_guidance(d) for d in detections])
        for det, g in zip(detections, guidances):
            det.guidance = g

    return AnalyzeResponse(
        model_version=model_version,
        detections=detections,
        llm_guidance=detections[0].guidance if detections else None,
    )


class AddressResolveRequest(BaseModel):
    address: str


@app.post("/v1/resolve-address")
async def resolve_address(payload: AddressResolveRequest):
    settings = get_ai_settings()
    if not settings.GEMINI_API_KEY:
        return {"found": False}

    prompt = (
        f'Xác định vị trí tại Việt Nam cho địa chỉ: "{payload.address}". '
        "Trả về DUY NHẤT JSON: "
        '{"found": true/false, "display_name": "Tên đường/phường, quận/huyện, tỉnh/thành", "latitude": 0.0, "longitude": 0.0}. '
        "Nếu địa chỉ không phải địa danh thực tế hoặc vô nghĩa thì đặt found=false."
    )
    models = list(
        dict.fromkeys(
            [
                settings.GEMINI_MODEL,
                "gemini-3.5-flash-lite",
                "gemini-flash-lite-latest",
                "gemini-3.1-flash-lite-preview",
            ]
        )
    )
    async with httpx.AsyncClient(timeout=10.0) as client:
        for m in models:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent?key={settings.GEMINI_API_KEY}"
            try:
                resp = await client.post(
                    url,
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.1},
                    },
                )
                if resp.status_code == 200:
                    text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = json.loads(text)
                    if parsed.get("found") and parsed.get("latitude") and parsed.get("longitude"):
                        return {
                            "found": True,
                            "display_name": str(parsed.get("display_name") or payload.address),
                            "latitude": float(parsed["latitude"]),
                            "longitude": float(parsed["longitude"]),
                        }
                    return {"found": False}
            except Exception:
                continue
    return {"found": False}
