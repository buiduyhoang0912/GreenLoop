import React, { useState } from "react";
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Download,
  Plus,
  Recycle,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { apiRequest } from "@/services/api";
import { Badge, Button, Card, Input, SelectBox } from "@/components/ui/primitives";
import {
  downloadCsv,
  type AdminAIScanItem,
  type AdminAIScansPayload,
  type AdminWasteMaterialRow,
  type WasteIntelligenceData,
} from "../types";

export function AdminWasteTab({
  categories,
  materials,
  intelligence,
  onReload,
}: {
  categories: { id: number; name: string }[];
  materials: AdminWasteMaterialRow[];
  intelligence: WasteIntelligenceData | null;
  onReload: () => Promise<void>;
}) {
  const [subTab, setSubTab] = useState<"catalog" | "intelligence">("catalog");
  const [showAddMat, setShowAddMat] = useState(false);
  const [matCatId, setMatCatId] = useState(String(categories[0]?.id || 1));
  const [matCode, setMatCode] = useState("");
  const [matName, setMatName] = useState("");
  const [matDesc, setMatDesc] = useState("");
  const [matRecyclable, setMatRecyclable] = useState("RECYCLABLE");
  const [matSafety, setMatSafety] = useState("SAFE");

  const [editingGuideMat, setEditingGuideMat] = useState<AdminWasteMaterialRow | null>(null);
  const [guideSteps, setGuideSteps] = useState("");
  const [guideWarnings, setGuideWarnings] = useState("");
  const [guideDisposal, setGuideDisposal] = useState("");
  const [msg, setMsg] = useState("");

  const handleCreateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest("/admin/waste-materials", {
      method: "POST",
      body: JSON.stringify({
        category_id: Number(matCatId),
        material_code: matCode,
        material_name: matName,
        description: matDesc || undefined,
        recyclable_status: matRecyclable,
        safety_level: matSafety,
      }),
    });
    setMatCode("");
    setMatName("");
    setMatDesc("");
    setShowAddMat(false);
    setMsg("Đã thêm nhóm rác mới.");
    await onReload();
  };

  const toggleMaterialActive = async (m: AdminWasteMaterialRow) => {
    const next = m.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    await apiRequest(`/admin/waste-materials/${m.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: next }),
    });
    await onReload();
  };

  const openGuideEditor = (m: AdminWasteMaterialRow) => {
    setEditingGuideMat(m);
    setGuideSteps((m.active_guide?.preparation_steps || ["Làm sạch sơ bộ", "Phân loại đúng nhóm"]).join("\n"));
    setGuideWarnings((m.active_guide?.safety_warnings || []).join("\n"));
    setGuideDisposal(m.active_guide?.disposal_method || "");
  };

  const saveSortingGuide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGuideMat) return;
    await apiRequest("/admin/sorting-guides", {
      method: "POST",
      body: JSON.stringify({
        material_id: editingGuideMat.id,
        preparation_steps: guideSteps.split("\n").map((s) => s.trim()).filter(Boolean),
        safety_warnings: guideWarnings.split("\n").map((s) => s.trim()).filter(Boolean),
        disposal_method: guideDisposal || undefined,
      }),
    });
    setMsg(`Đã cập nhật hướng dẫn phân loại mới cho ${editingGuideMat.material_code}.`);
    setEditingGuideMat(null);
    await onReload();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={subTab === "catalog" ? "primary" : "outline"}
            onClick={() => setSubTab("catalog")}
          >
            <Recycle className="h-4 w-4" /> Danh mục rác & Hướng dẫn xử lý
          </Button>
          <Button
            size="sm"
            variant={subTab === "intelligence" ? "primary" : "outline"}
            onClick={() => setSubTab("intelligence")}
          >
            <Sparkles className="h-4 w-4" /> Waste Intelligence (Trung tâm dữ liệu rác)
          </Button>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setShowAddMat((v) => !v)}>
          <Plus className="h-4 w-4" /> Thêm loại rác
        </Button>
      </div>

      {msg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      {showAddMat && (
        <Card className="border-emerald-200">
          <form onSubmit={handleCreateMaterial} className="grid gap-3 sm:grid-cols-2">
            <SelectBox
              value={matCatId}
              onChange={setMatCatId}
              searchable={false}
              options={categories.map((c) => ({ value: String(c.id), label: c.name }))}
            />
            <Input
              placeholder="Mã phân loại (VD: E_WASTE) *"
              value={matCode}
              onChange={(e) => setMatCode(e.target.value)}
              required
            />
            <Input
              placeholder="Tên loại rác (VD: Rác thải điện tử) *"
              value={matName}
              onChange={(e) => setMatName(e.target.value)}
              required
            />
            <Input
              placeholder="Mô tả vật liệu / lưu ý đặc biệt"
              value={matDesc}
              onChange={(e) => setMatDesc(e.target.value)}
            />
            <SelectBox
              value={matRecyclable}
              onChange={setMatRecyclable}
              searchable={false}
              options={[
                { value: "RECYCLABLE", label: "Có thể tái chế (RECYCLABLE)" },
                { value: "HAZARDOUS", label: "Chất thải nguy hại (HAZARDOUS)" },
                { value: "NON_RECYCLABLE", label: "Không tái chế (NON_RECYCLABLE)" },
                { value: "CHECK_LOCAL", label: "Kiểm tra điểm thu gom địa phương" },
              ]}
            />
            <SelectBox
              value={matSafety}
              onChange={setMatSafety}
              searchable={false}
              options={[
                { value: "SAFE", label: "An toàn (SAFE)" },
                { value: "CAUTION", label: "Cần thận trọng (CAUTION)" },
                { value: "HAZARDOUS", label: "Nguy hại (HAZARDOUS)" },
              ]}
            />
            <div className="sm:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowAddMat(false)}>Hủy</Button>
              <Button type="submit">Lưu loại rác</Button>
            </div>
          </form>
        </Card>
      )}

      {editingGuideMat && (
        <Card className="border-emerald-200 bg-emerald-50/20 space-y-3">
          <h3 className="font-bold text-slate-900">
            Chỉnh sửa hướng dẫn phân loại: {editingGuideMat.material_name} ({editingGuideMat.material_code})
          </h3>
          <form onSubmit={saveSortingGuide} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Các bước chuẩn bị & làm sạch (mỗi dòng 1 bước)
              </label>
              <textarea
                rows={3}
                value={guideSteps}
                onChange={(e) => setGuideSteps(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Cảnh báo an toàn (mỗi dòng 1 ý)
              </label>
              <textarea
                rows={2}
                value={guideWarnings}
                onChange={(e) => setGuideWarnings(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <Input
              placeholder="Phương thức xử lý / nơi tiếp nhận"
              value={guideDisposal}
              onChange={(e) => setGuideDisposal(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditingGuideMat(null)}>Hủy</Button>
              <Button type="submit">Lưu phiên bản hướng dẫn mới</Button>
            </div>
          </form>
        </Card>
      )}

      {subTab === "catalog" ? (
        <Card className="space-y-3">
          <h3 className="font-bold text-slate-900">Danh mục vật liệu & quy tắc phân loại ({materials.length})</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2 pr-3">Mã & Tên vật liệu</th>
                  <th className="py-2 pr-3">Nhóm chính</th>
                  <th className="py-2 pr-3">Tái chế & Nguy hại</th>
                  <th className="py-2 pr-3">Hướng dẫn đang áp dụng</th>
                  <th className="py-2 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {materials.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-slate-900">{m.material_name}</p>
                      <p className="text-xs font-mono text-emerald-700">{m.material_code}</p>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-600">{m.category_name}</td>
                    <td className="py-2.5 pr-3">
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={m.recyclable_status === "HAZARDOUS" ? "red" : "green"}>
                          {m.recyclable_status}
                        </Badge>
                        <Badge tone={m.safety_level === "HAZARDOUS" ? "red" : m.safety_level === "CAUTION" ? "amber" : "slate"}>
                          {m.safety_level}
                        </Badge>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-600 max-w-xs">
                      {m.active_guide ? (
                        <span>v{m.active_guide.version} • {m.active_guide.preparation_steps.slice(0, 2).join("; ")}</span>
                      ) : (
                        <span className="text-slate-400">Chưa có hướng dẫn</span>
                      )}
                    </td>
                    <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      <Button size="sm" variant="outline" onClick={() => openGuideEditor(m)}>
                        Sửa hướng dẫn
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => toggleMaterialActive(m)}>
                        {m.status === "ACTIVE" ? "Tắt" : "Bật"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="space-y-5">
          {intelligence && intelligence.missing_collection_coverage.length > 0 && (
            <Card className="border-amber-200 bg-amber-50/40 space-y-2">
              <p className="font-bold text-sm text-amber-900 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" /> Cảnh báo thiếu điểm thu gom
              </p>
              <div className="flex flex-wrap gap-2">
                {intelligence.missing_collection_coverage.map((m) => (
                  <Badge key={m.material_code} tone="amber">
                    {m.material_name} ({m.material_code}) — 0 trạm nhận
                  </Badge>
                ))}
              </div>
            </Card>
          )}

          <Card className="space-y-3">
            <h3 className="font-bold text-slate-900">Phân tích nhu cầu & mức độ phủ điểm thu gom</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2 pr-3">Vật liệu</th>
                    <th className="py-2 pr-3">Số lượt AI Scan</th>
                    <th className="py-2 pr-3">Ca độ tin cậy thấp / nhầm</th>
                    <th className="py-2">Số trạm tiếp nhận</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(intelligence?.material_insights || []).map((row) => (
                    <tr key={row.material_code}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">
                        {row.material_name} <span className="text-xs font-mono text-slate-400">({row.material_code})</span>
                      </td>
                      <td className="py-2.5 pr-3">{row.scan_count}</td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={row.low_confidence_count > 0 ? "amber" : "slate"}>
                          {row.low_confidence_count}
                        </Badge>
                      </td>
                      <td className="py-2.5">
                        <Badge tone={row.collection_point_count > 0 ? "green" : "red"}>
                          {row.collection_point_count} trạm
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

export function AdminAiTab({
  aiPayload,
  materials,
  onReload,
}: {
  aiPayload: AdminAIScansPayload | null;
  materials: AdminWasteMaterialRow[];
  onReload: () => Promise<void>;
}) {
  const [filterMode, setFilterMode] = useState<"ALL" | "REVIEW" | "HAZARDOUS">("ALL");
  const [correctionCodes, setCorrectionCodes] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState("");

  if (!aiPayload) {
    return <Card className="py-10 text-center text-sm text-slate-500">Đang tải dữ liệu AI...</Card>;
  }

  const m = aiPayload.metrics;
  const filteredScans = aiPayload.scans.filter((s) => {
    if (filterMode === "REVIEW") {
      return s.confidence_tier !== "HIGH" || Boolean(s.feedback_note) || s.scan_status !== "COMPLETED";
    }
    if (filterMode === "HAZARDOUS") return s.is_hazardous;
    return true;
  });

  const handleCorrectScan = async (scan: AdminAIScanItem) => {
    const code = correctionCodes[scan.id] || scan.material_code || "PET";
    await apiRequest(`/admin/ai-scans/${scan.id}/correct`, {
      method: "PATCH",
      body: JSON.stringify({
        material_code: code,
        admin_note: `Admin đã hiệu chỉnh nhãn thành ${code}`,
      }),
    });
    setMsg(`Đã xác minh / cập nhật nhãn cho AI Scan #${scan.id} → ${code}.`);
    await onReload();
  };

  const handleExportCsv = () => {
    downloadCsv(
      "greenloop_ai_scans.csv",
      ["ID", "Nguoi dung", "Nhan AI", "Nhom vat lieu", "Do tin cay (%)", "Muc tin cay", "Nguy hai", "Phan hoi"],
      aiPayload.scans.map((s) => [
        s.id,
        s.user_name,
        s.detected_label,
        s.material_code || "",
        s.confidence_pct,
        s.confidence_tier,
        s.is_hazardous ? "CO" : "KHONG",
        s.feedback_note || "",
      ])
    );
  };

  return (
    <div className="space-y-5">
      {/* AI Metrics & Rules */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <p className="text-xs text-slate-500">Độ chính xác ước tính</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{m.estimated_accuracy_pct}%</p>
          <p className="text-xs text-slate-500">Cao (90–100%): {m.high_confidence_count} ca</p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Trung bình (70–89%)</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-600">{m.medium_confidence_count}</p>
          <p className="text-xs text-slate-500">Gợi ý kèm yêu cầu xác nhận</p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Thấp (&lt; 70%) / Cần chụp lại</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-600">{m.low_confidence_count}</p>
          <p className="text-xs text-slate-500">Phản hồi từ user: {m.feedback_count}</p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Nhận diện Rác Nguy Hại</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-700 flex items-center gap-1.5">
            <ShieldAlert className="h-5 w-5" /> {m.hazardous_count}
          </p>
          <p className="text-xs text-slate-500">Theo dõi an toàn riêng biệt</p>
        </Card>
      </div>

      {m.confusion_pairs.length > 0 && (
        <Card className="space-y-2">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Brain className="h-4 w-4 text-indigo-600" /> AI Error Center — Các cặp nhãn dễ nhầm lẫn
          </h3>
          <div className="flex flex-wrap gap-2">
            {m.confusion_pairs.map((p) => (
              <Badge key={p.pair} tone="amber">
                {p.pair} ({p.count} lần)
              </Badge>
            ))}
          </div>
        </Card>
      )}

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" /> {msg}
        </div>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={filterMode === "ALL" ? "primary" : "outline"} onClick={() => setFilterMode("ALL")}>
              Tất cả ({aiPayload.scans.length})
            </Button>
            <Button size="sm" variant={filterMode === "REVIEW" ? "primary" : "outline"} onClick={() => setFilterMode("REVIEW")}>
              Cần kiểm tra / Góp ý
            </Button>
            <Button size="sm" variant={filterMode === "HAZARDOUS" ? "primary" : "outline"} onClick={() => setFilterMode("HAZARDOUS")}>
              Rác nguy hại
            </Button>
          </div>
          <Button size="sm" variant="secondary" onClick={handleExportCsv}>
            <Download className="h-4 w-4" /> Xuất CSV dữ liệu AI
          </Button>
        </div>

        <div className="space-y-3">
          {filteredScans.map((scan) => (
            <div key={scan.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-sm">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={scan.image_url}
                  alt={scan.detected_label}
                  className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 object-cover bg-slate-50"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-slate-900">AI#{scan.id}</span>
                    <span className="text-slate-600">• {scan.user_name}</span>
                    <Badge tone={scan.confidence_tier === "HIGH" ? "green" : scan.confidence_tier === "MEDIUM" ? "amber" : "red"}>
                      {scan.confidence_pct}% ({scan.confidence_tier})
                    </Badge>
                    {scan.is_hazardous && <Badge tone="red">NGUY HẠI</Badge>}
                  </div>
                  <p className="text-xs text-slate-700">
                    Kết quả: <strong>{scan.detected_label}</strong> → Nhóm{" "}
                    <strong>{scan.material_name || scan.material_code || "Chưa gán"}</strong> ({scan.processing_time_ms} ms)
                  </p>
                  {scan.feedback_note && (
                    <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-2 py-0.5 inline-block">
                      Phản hồi: {scan.feedback_note}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <SelectBox
                  size="sm"
                  value={correctionCodes[scan.id] || scan.material_code || "PET"}
                  onChange={(val) => setCorrectionCodes((prev) => ({ ...prev, [scan.id]: val }))}
                  className="w-52"
                  options={materials.map((mat) => ({
                    value: mat.material_code,
                    label: mat.material_name,
                    hint: mat.material_code,
                  }))}
                />
                <Button size="sm" variant="secondary" onClick={() => handleCorrectScan(scan)}>
                  Xác minh / Chỉnh nhãn
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
