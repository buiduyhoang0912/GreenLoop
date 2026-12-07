from io import BytesIO
from fastapi.testclient import TestClient
from PIL import Image

from app.main import advisor, app, detector

client = TestClient(app)


def _img_bytes(color=(30, 120, 210)) -> BytesIO:
    buf = BytesIO()
    Image.new("RGB", (128, 128), color).save(buf, format="PNG")
    buf.seek(0)
    return buf


def test_ai_service_analyze_pet(monkeypatch):
    monkeypatch.setattr(detector.settings, "VISION_BACKEND", "fallback")
    monkeypatch.setattr(advisor.settings, "LLM_PROVIDER", "fallback")
    resp = client.post("/v1/analyze", files={"image": ("pet_bottle.png", _img_bytes(), "image/png")})
    assert resp.status_code == 200
    data = resp.json()
    assert data["detections"][0]["label"] == "PET"
    assert data["llm_guidance"]["classification"] == "RECYCLABLE"


def test_ai_service_analyze_hazardous_battery(monkeypatch):
    monkeypatch.setattr(detector.settings, "VISION_BACKEND", "fallback")
    monkeypatch.setattr(advisor.settings, "LLM_PROVIDER", "fallback")
    resp = client.post("/v1/analyze", files={"image": ("pin_battery.png", _img_bytes(), "image/png")})
    assert resp.status_code == 200
    data = resp.json()
    assert data["detections"][0]["label"] == "HAZARDOUS_BATTERY"
    assert len(data["llm_guidance"]["safety_warnings"]) > 0
