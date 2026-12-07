import json
from typing import Any, Optional
import httpx

from app.config import get_ai_settings
from app.models.schemas import ConditionAssessment, LLMGuidance
from app.prompts.sorting_prompt import build_sorting_prompt


class SortingAdvisor:
    def __init__(self) -> None:
        self.settings = get_ai_settings()

    def _deterministic_guidance(
        self,
        material_code: str,
        confidence: float,
        rule: dict[str, Any],
        product_name: Optional[str] = None,
        product_definition: Optional[str] = None,
        condition_assessment: Optional[dict[str, Any]] = None,
    ) -> LLMGuidance:
        material_name = rule.get("material_name", material_code)
        classification = rule.get("recyclable_status", "CHECK_LOCAL")
        legal_group = rule.get("legal_group", "Nhóm phân loại theo quy định")
        sub_group_code = rule.get("sub_group_code", material_code)
        sub_group_name = rule.get("sub_group_name", material_name)
        biodegradability = rule.get("biodegradability", "Chưa xác định")
        safety_level = rule.get("safety_level", "SAFE")
        hazard_level = (
            "Nguy hại / Cần thu gom riêng"
            if safety_level == "HAZARDOUS"
            else ("Lưu ý an toàn (vật sắc nhọn / áp suất)" if safety_level == "CAUTION" else "Thấp trong điều kiện bình thường")
        )
        steps = list(rule.get("sorting_steps") or [])
        warnings = list(rule.get("safety_warnings") or [])
        tips = [t for t in [rule.get("cleaning_instructions"), rule.get("packaging_instructions")] if t]
        advice = rule.get("disposal_method", "Tìm điểm thu gom phù hợp trên bản đồ GreenLoop.")

        cond_dict = dict(condition_assessment or {})
        cond_dict.setdefault("biodegradability", biodegradability)
        cond_dict.setdefault("hazard_level", hazard_level)
        cond_obj = ConditionAssessment(**cond_dict)
        prod_display = product_name or material_name

        if confidence < self.settings.CONFIDENCE_LOW_THRESHOLD or material_code == "MIXED_UNKNOWN":
            summary = (
                f"Độ tin cậy nhận diện thấp ({int(confidence * 100)}%). "
                "Vui lòng chụp lại rõ nét hơn hoặc chọn thủ công đúng vật liệu."
            )
        elif cond_obj.reusable:
            summary = (
                f"{prod_display} ({cond_obj.quality_label} • {cond_obj.cleanliness}) được xếp vào {legal_group} ({sub_group_code}). "
                f"Nếu vẫn dùng tốt, ưu tiên tái sử dụng/bán lại; khi thải bỏ hãy xử lý theo hướng dẫn bên dưới."
            )
        else:
            summary = (
                f"{prod_display} ({cond_obj.cleanliness}) được phân vào {legal_group} "
                f"[{sub_group_code} – {sub_group_name}]."
            )

        return LLMGuidance(
            product_name=prod_display,
            product_definition=product_definition or f"Vật phẩm thuộc nhóm {material_name}.",
            legal_group=legal_group,
            sub_group_code=sub_group_code,
            sub_group_name=sub_group_name,
            biodegradability=cond_obj.biodegradability,
            hazard_level=cond_obj.hazard_level,
            condition_assessment=cond_obj,
            material_name=material_name,
            classification=classification,
            summary=summary,
            sorting_steps=steps,
            safety_warnings=warnings,
            preparation_tips=tips,
            collection_advice=advice,
        )

    @staticmethod
    def _enforce_verified_fields(
        parsed: LLMGuidance,
        verified_rule: dict[str, Any],
        product_name: Optional[str],
        product_definition: Optional[str],
        condition_assessment: Optional[dict[str, Any]],
    ) -> LLMGuidance:
        verified_warnings = list(verified_rule.get("safety_warnings") or [])
        if verified_rule.get("safety_level") == "HAZARDOUS" and verified_warnings and not parsed.safety_warnings:
            parsed.safety_warnings = verified_warnings
        if not parsed.product_name and product_name:
            parsed.product_name = product_name
        if not parsed.product_definition and product_definition:
            parsed.product_definition = product_definition
        if not parsed.legal_group:
            parsed.legal_group = verified_rule.get("legal_group")
        if not parsed.sub_group_code:
            parsed.sub_group_code = verified_rule.get("sub_group_code")
        if not parsed.sub_group_name:
            parsed.sub_group_name = verified_rule.get("sub_group_name")
        if not parsed.biodegradability:
            parsed.biodegradability = verified_rule.get("biodegradability")
        if not parsed.condition_assessment and condition_assessment:
            parsed.condition_assessment = ConditionAssessment(**condition_assessment)
        return parsed

    async def generate_guidance(
        self,
        material_code: str,
        confidence: float,
        verified_rule: dict[str, Any],
        product_name: Optional[str] = None,
        product_definition: Optional[str] = None,
        condition_assessment: Optional[dict[str, Any]] = None,
    ) -> LLMGuidance:
        provider = self.settings.LLM_PROVIDER.lower()
        if provider == "fallback":
            return self._deterministic_guidance(
                material_code, confidence, verified_rule, product_name, product_definition, condition_assessment
            )

        prompt = build_sorting_prompt(
            material_code, confidence, verified_rule, product_name, product_definition, condition_assessment
        )

        if provider in ("auto", "gemini") and self.settings.GEMINI_API_KEY:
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
            async with httpx.AsyncClient(timeout=12.0) as client:
                for model_name in candidate_models:
                    url = (
                        f"https://generativelanguage.googleapis.com/v1beta/models/"
                        f"{model_name}:generateContent?key={self.settings.GEMINI_API_KEY}"
                    )
                    try:
                        resp = await client.post(
                            url,
                            json={
                                "contents": [{"parts": [{"text": prompt}]}],
                                "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
                            },
                        )
                        if resp.status_code == 200:
                            text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                            parsed = LLMGuidance.model_validate(json.loads(text))
                            return self._enforce_verified_fields(
                                parsed, verified_rule, product_name, product_definition, condition_assessment
                            )
                    except Exception:
                        continue

        if provider in ("auto", "openai") and self.settings.LLM_API_KEY:
            try:
                async with httpx.AsyncClient(timeout=12.0) as client:
                    resp = await client.post(
                        f"{self.settings.LLM_BASE_URL.rstrip('/')}/chat/completions",
                        headers={"Authorization": f"Bearer {self.settings.LLM_API_KEY}"},
                        json={
                            "model": self.settings.LLM_MODEL,
                            "messages": [{"role": "user", "content": prompt}],
                            "response_format": {"type": "json_object"},
                            "temperature": 0.2,
                        },
                    )
                    if resp.status_code == 200:
                        content = resp.json()["choices"][0]["message"]["content"]
                        parsed = LLMGuidance.model_validate(json.loads(content))
                        return self._enforce_verified_fields(
                            parsed, verified_rule, product_name, product_definition, condition_assessment
                        )
            except Exception:
                pass

        return self._deterministic_guidance(
            material_code, confidence, verified_rule, product_name, product_definition, condition_assessment
        )
