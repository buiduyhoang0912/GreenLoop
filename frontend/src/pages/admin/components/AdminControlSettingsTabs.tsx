import React, { useState } from "react";
import {
  BarChart3,
  BellRing,
  CheckCircle2,
  Download,
  Flag,
  History,
  Leaf,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { apiRequest } from "@/services/api";
import { Badge, Button, Card, Input, SelectBox } from "@/components/ui/primitives";
import {
  downloadCsv,
  type AdminAuditLogRow,
  type AdminReportRow,
  type AdminSystemSettings,
  type AnalyticsOverview,
} from "../types";

export function AdminModerationTab({
  reports,
  onReload,
}: {
  reports: AdminReportRow[];
  onReload: () => Promise<void>;
}) {
  const [filterStatus, setFilterStatus] = useState("");
  const filtered = reports.filter((r) => !filterStatus || r.status === filterStatus);

  const updateReport = async (id: number, statusVal: "OPEN" | "REVIEWED" | "DISMISSED") => {
    await apiRequest(`/admin/reports/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: statusVal }),
    });
    await onReload();
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Flag className="h-5 w-5 text-rose-600" /> Kiểm duyệt & Xử lý báo cáo ({filtered.length})
          </h2>
          <p className="text-xs text-slate-500">Tiếp nhận khiếu nại bài đăng, người dùng, điểm thu gom hoặc gian lận xu.</p>
        </div>
        <SelectBox
          value={filterStatus}
          onChange={setFilterStatus}
          searchable={false}
          className="w-44"
          options={[
            { value: "", label: "Tất cả trạng thái" },
            { value: "OPEN", label: "Chờ xử lý (OPEN)" },
            { value: "REVIEWED", label: "Đã xử lý (REVIEWED)" },
            { value: "DISMISSED", label: "Đã bác bỏ (DISMISSED)" },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-400">Không có báo cáo nào trong bộ lọc này.</p>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-sm">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={r.status === "OPEN" ? "red" : r.status === "REVIEWED" ? "green" : "slate"}>
                    {r.status}
                  </Badge>
                  <span className="font-bold text-slate-900">
                    Báo cáo #{r.id} • {r.target_type} #{r.target_id}
                  </span>
                </div>
                <p className="text-xs text-slate-700 mt-1">{r.reason}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Người báo cáo: {r.reporter_name} • {new Date(r.created_at).toLocaleString("vi-VN")}
                </p>
              </div>
              <div className="flex gap-2">
                {r.status !== "REVIEWED" && (
                  <Button size="sm" onClick={() => updateReport(r.id, "REVIEWED")}>
                    Đánh dấu đã xử lý
                  </Button>
                )}
                {r.status === "OPEN" && (
                  <Button size="sm" variant="outline" onClick={() => updateReport(r.id, "DISMISSED")}>
                    Bỏ qua
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function AdminAnalyticsTab({ analytics }: { analytics: AnalyticsOverview | null }) {
  if (!analytics) {
    return <Card className="py-10 text-center text-sm text-slate-500">Đang tải phân tích...</Card>;
  }
  const env = analytics.environmental_impact;

  const exportImpactCsv = () => {
    downloadCsv(
      "greenloop_environmental_impact.csv",
      ["Vat lieu", "Khoi luong thu hoi (kg)"],
      env.top_materials.map((m) => [m.material, m.weight_kg])
    );
  };

  return (
    <div className="space-y-5">
      <Card className="border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50/40 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-emerald-950 flex items-center gap-2">
              <Leaf className="h-5 w-5 text-emerald-600" /> Báo cáo Tác động Môi trường (Đã xác nhận)
            </h2>
            <p className="text-xs text-emerald-800">
              Chỉ tổng hợp từ các giao dịch giao nhận đã hoàn tất xác nhận (không tự suy diễn hệ số CO₂ khi chưa kiểm chứng).
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={exportImpactCsv}>
            <Download className="h-4 w-4" /> Xuất CSV báo cáo
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl bg-white p-4 border border-emerald-100">
            <p className="text-xs text-slate-500">Tổng rác tái chế đã xác nhận</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-700">{env.total_recycled_kg} kg</p>
          </div>
          <div className="rounded-xl bg-white p-4 border border-emerald-100">
            <p className="text-xs text-slate-500">Lượt bàn giao hợp lệ</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{env.completed_dropoffs}</p>
          </div>
          <div className="rounded-xl bg-white p-4 border border-emerald-100">
            <p className="text-xs text-slate-500">Lượt tham gia phân loại</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{env.active_participants}</p>
          </div>
        </div>
      </Card>

      <Card className="space-y-3">
        <h3 className="font-bold text-slate-900 flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-emerald-600" /> Khối lượng thu hồi chi tiết theo vật liệu
        </h3>
        {env.top_materials.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">Chưa có giao dịch thu gom hoàn tất nào.</p>
        ) : (
          <div className="space-y-2">
            {env.top_materials.map((m) => (
              <div key={m.material} className="flex items-center justify-between border-b border-slate-100 pb-2 text-sm">
                <span className="font-medium text-slate-800">{m.material}</span>
                <span className="font-bold text-emerald-700">{m.weight_kg} kg</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function AdminNotificationsTab({
  history,
  onReload,
}: {
  history: { id: number; details: { target_group?: string; count?: number; title?: string }; created_at: string }[];
  onReload: () => Promise<void>;
}) {
  const [targetGroup, setTargetGroup] = useState("ALL");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [msg, setMsg] = useState("");

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ sent_count: number }>("/admin/notifications/broadcast", {
      method: "POST",
      body: JSON.stringify({ target_group: targetGroup, title, content }),
    });
    setTitle("");
    setContent("");
    setMsg(`Đã gửi thông báo hệ thống tới ${res.sent_count} tài khoản.`);
    await onReload();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <BellRing className="h-5 w-5 text-emerald-600" /> Phát thông báo toàn hệ thống
        </h2>
        <form onSubmit={handleBroadcast} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Nhóm người nhận</label>
            <SelectBox
              value={targetGroup}
              onChange={setTargetGroup}
              searchable={false}
              options={[
                { value: "ALL", label: "Tất cả tài khoản hoạt động" },
                { value: "USER", label: "Người dân (USER)" },
                { value: "COLLECTOR", label: "Đơn vị thu gom (COLLECTOR)" },
              ]}
            />
          </div>
          <Input placeholder="Tiêu đề thông báo (VD: Chiến dịch thu gom chai nhựa) *" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <textarea
            rows={4}
            placeholder="Nội dung chi tiết thông báo..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            required
          />
          {msg && (
            <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="h-4 w-4" /> {msg}
            </p>
          )}
          <Button type="submit">Gửi thông báo ngay</Button>
        </form>
      </Card>

      <Card className="space-y-3">
        <h3 className="font-bold text-slate-900">Lịch sử gửi thông báo</h3>
        <div className="max-h-80 space-y-2 overflow-y-auto text-sm">
          {history.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">Chưa có thông báo phát hành nào.</p>
          ) : (
            history.map((h) => (
              <div key={h.id} className="rounded-xl border border-slate-100 p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{h.details.title || "Thông báo hệ thống"}</span>
                  <Badge tone="green">{h.details.target_group} ({h.details.count} TK)</Badge>
                </div>
                <p className="text-xs text-slate-400">{new Date(h.created_at).toLocaleString("vi-VN")}</p>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}

const RBAC_MATRIX = [
  { feature: "Dashboard & Tổng quan", superAdmin: "✓", sysAdmin: "✓", wasteMgr: "✓", mod: "✓" },
  { feature: "Quản lý Người dùng", superAdmin: "✓", sysAdmin: "✓", wasteMgr: "Xem", mod: "Xem" },
  { feature: "Điểm thu gom & Hiệu suất", superAdmin: "✓", sysAdmin: "✓", wasteMgr: "✓", mod: "Xem" },
  { feature: "Danh mục rác & AI", superAdmin: "✓", sysAdmin: "✓", wasteMgr: "✓", mod: "Xem" },
  { feature: "Marketplace & Kiểm duyệt", superAdmin: "✓", sysAdmin: "✓", wasteMgr: "Xem", mod: "✓" },
  { feature: "Giao nhận & Điểm thưởng", superAdmin: "✓", sysAdmin: "✓", wasteMgr: "✓", mod: "Xem" },
  { feature: "Phân quyền & Cài đặt hệ thống", superAdmin: "✓", sysAdmin: "✓", wasteMgr: "✗", mod: "✗" },
];

export function AdminSettingsAuditTab({
  settings,
  auditLogs,
  onReload,
}: {
  settings: AdminSystemSettings | null;
  auditLogs: AdminAuditLogRow[];
  onReload: () => Promise<void>;
}) {
  const [siteName, setSiteName] = useState(settings?.site_name || "GreenLoop");
  const [highThres, setHighThres] = useState(String(settings?.ai_high_threshold ?? 90));
  const [medThres, setMedThres] = useState(String(settings?.ai_medium_threshold ?? 70));
  const [bonus, setBonus] = useState(String(settings?.default_reward_bonus ?? 5));
  const [maintenance, setMaintenance] = useState(Boolean(settings?.maintenance_mode));
  const [msg, setMsg] = useState("");

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest("/admin/settings", {
      method: "PATCH",
      body: JSON.stringify({
        site_name: siteName,
        ai_high_threshold: Number(highThres),
        ai_medium_threshold: Number(medThres),
        default_reward_bonus: Number(bonus),
        maintenance_mode: maintenance,
      }),
    });
    setMsg("Đã lưu cấu hình hệ thống và ghi nhật ký Audit Log.");
    await onReload();
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Settings className="h-5 w-5 text-emerald-600" /> Cài đặt Hệ thống & Ngưỡng AI
          </h2>
          <form onSubmit={handleSaveSettings} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Tên nền tảng</label>
              <Input value={siteName} onChange={(e) => setSiteName(e.target.value)} required />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">AI Tin cậy cao (%)</label>
                <Input type="number" min={70} max={100} value={highThres} onChange={(e) => setHighThres(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">AI Trung bình (%)</label>
                <Input type="number" min={40} max={89} value={medThres} onChange={(e) => setMedThres(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Xu thưởng giao dịch</label>
                <Input type="number" min={0} max={500} value={bonus} onChange={(e) => setBonus(e.target.value)} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={maintenance}
                onChange={(e) => setMaintenance(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              Chế độ bảo trì hệ thống (Maintenance Mode)
            </label>
            {msg && (
              <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="h-4 w-4" /> {msg}
              </p>
            )}
            <Button type="submit">Lưu cấu hình</Button>
          </form>
        </Card>

        <Card className="space-y-3">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" /> Ma trận phân quyền Admin 4 cấp (RBAC)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5 pr-2">Nghiệp vụ</th>
                  <th className="py-1.5 px-2 text-center">Super Admin</th>
                  <th className="py-1.5 px-2 text-center">System</th>
                  <th className="py-1.5 px-2 text-center">Waste Mgr</th>
                  <th className="py-1.5 pl-2 text-center">Moderator</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {RBAC_MATRIX.map((row) => (
                  <tr key={row.feature}>
                    <td className="py-1.5 pr-2 font-medium text-slate-800">{row.feature}</td>
                    <td className="py-1.5 px-2 text-center font-bold text-emerald-700">{row.superAdmin}</td>
                    <td className="py-1.5 px-2 text-center font-bold text-emerald-700">{row.sysAdmin}</td>
                    <td className="py-1.5 px-2 text-center text-slate-700">{row.wasteMgr}</td>
                    <td className="py-1.5 pl-2 text-center text-slate-700">{row.mod}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card className="space-y-3">
        <h3 className="font-bold text-slate-900 flex items-center gap-2">
          <History className="h-4 w-4 text-emerald-600" /> Nhật ký hoạt động quản trị (Audit Log)
        </h3>
        <div className="max-h-72 overflow-y-auto space-y-1.5 text-xs">
          {auditLogs.map((log) => (
            <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
              <div>
                <span className="font-bold text-slate-900">{log.actor_name}</span>{" "}
                <Badge tone="blue">{log.action}</Badge>{" "}
                <span className="text-slate-600">
                  {log.entity_type} {log.entity_id ? `#${log.entity_id}` : ""}
                </span>
                {log.new_value_json && (
                  <span className="ml-2 font-mono text-[11px] text-slate-400">{log.new_value_json}</span>
                )}
              </div>
              <span className="text-slate-400">{new Date(log.created_at).toLocaleString("vi-VN")}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
