import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import {
  Activity,
  Award,
  Check,
  Coins,
  ExternalLink,
  Lock,
  MapPin,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Unlock,
  XCircle,
} from "lucide-react";
import { apiRequest } from "@/services/api";
import type { CollectionPoint } from "@/types";
import { Badge, Button, Card, FieldError, Input, SelectBox } from "@/components/ui/primitives";
import type { AdminUserRow, CollectorItem, RecyclerPerformanceItem } from "../types";

export function AdminUsersTab({
  users,
  onReload,
}: {
  users: AdminUserRow[];
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedUser, setSelectedUser] = useState<AdminUserRow | null>(null);
  const [activity, setActivity] = useState<{
    wallet_balance: number;
    coin_transactions: { id: number; transaction_type: string; amount: number; description?: string; created_at: string }[];
    recent_scans: { id: number; scan_status: string; created_at: string }[];
    recent_requests: { id: number; status: string; collection_point_name: string; created_at: string }[];
  } | null>(null);
  const [roleDraft, setRoleDraft] = useState("USER");
  const [msg, setMsg] = useState("");
  const [lockingUser, setLockingUser] = useState<AdminUserRow | null>(null);
  const [lockReason, setLockReason] = useState("");
  const [lockReasonError, setLockReasonError] = useState("");
  const [submittingLock, setSubmittingLock] = useState(false);

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    const matchText =
      !q ||
      u.full_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.phone || "").toLowerCase().includes(q);
    const matchRole = !roleFilter || u.roles.includes(roleFilter);
    const matchStatus = !statusFilter || u.status === statusFilter;
    return matchText && matchRole && matchStatus;
  });

  const handleLockClick = (u: AdminUserRow) => {
    if (u.status === "locked") {
      apiRequest(`/admin/users/${u.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "active", reason: "Mở khóa bởi quản trị viên" }),
      }).then(() => onReload());
      return;
    }
    setLockingUser(u);
    setLockReason("");
    setLockReasonError("");
  };

  const confirmLockUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockingUser) return;
    const cleaned = lockReason.trim();
    if (cleaned.length < 3) {
      setLockReasonError("Vui lòng nhập lý do khóa tài khoản (ít nhất 3 ký tự).");
      return;
    }
    setSubmittingLock(true);
    try {
      await apiRequest(`/admin/users/${lockingUser.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "locked", reason: cleaned }),
      });
      setLockingUser(null);
      setLockReason("");
      setLockReasonError("");
      setMsg(`Đã khóa tài khoản ${lockingUser.full_name} và gửi thông báo lý do tới người dùng.`);
      await onReload();
    } catch (err) {
      setLockReasonError(err instanceof Error ? err.message : "Không thể khóa tài khoản.");
    } finally {
      setSubmittingLock(false);
    }
  };

  const openDetail = async (u: AdminUserRow) => {
    setSelectedUser(u);
    setRoleDraft(u.roles[0] || "USER");
    setMsg("");
    const data = await apiRequest<typeof activity>(`/admin/users/${u.id}/activity`);
    setActivity(data);
  };

  const assignRole = async () => {
    if (!selectedUser) return;
    const nextRoles =
      roleDraft === "USER" ? ["USER"] : Array.from(new Set([roleDraft, "USER"]));
    await apiRequest(`/admin/users/${selectedUser.id}/roles`, {
      method: "PATCH",
      body: JSON.stringify({ roles: nextRoles }),
    });
    setMsg("Đã cập nhật vai trò người dùng.");
    await onReload();
  };

  return (
    <div className="space-y-5">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Quản lý người dùng ({filtered.length})</h2>
            <p className="text-xs text-slate-500">
              Tìm kiếm theo tên/email/SĐT, kiểm tra xu thưởng, khóa/mở khóa và phân quyền cấp Admin.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative w-60">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên, email, SĐT..."
                className="pl-9"
              />
            </div>
            <SelectBox
              value={roleFilter}
              onChange={setRoleFilter}
              className="w-44"
              searchable={false}
              options={[
                { value: "", label: "Tất cả vai trò" },
                { value: "USER", label: "Người dân (USER)" },
                { value: "COLLECTOR", label: "Thu gom (COLLECTOR)" },
                { value: "ADMIN", label: "ADMIN" },
                { value: "SUPER_ADMIN", label: "SUPER_ADMIN" },
                { value: "WASTE_MANAGER", label: "WASTE_MANAGER" },
                { value: "MODERATOR", label: "MODERATOR" },
              ]}
            />
            <SelectBox
              value={statusFilter}
              onChange={setStatusFilter}
              className="w-40"
              searchable={false}
              options={[
                { value: "", label: "Tất cả trạng thái" },
                { value: "active", label: "Hoạt động" },
                { value: "locked", label: "Đã khóa" },
              ]}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2 pr-3">ID & Họ tên</th>
                <th className="py-2 pr-3">Liên hệ</th>
                <th className="py-2 pr-3">Vai trò</th>
                <th className="py-2 pr-3">Ví Xu / Hoạt động</th>
                <th className="py-2 pr-3">Trạng thái</th>
                <th className="py-2 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold text-slate-900">
                      #{u.id} • {u.full_name}
                    </p>
                    <p className="text-xs text-slate-400">
                      Tham gia {new Date(u.created_at).toLocaleDateString("vi-VN")}
                    </p>
                  </td>
                  <td className="py-2.5 pr-3 text-xs">
                    <p className="text-slate-700">{u.email}</p>
                    <p className="text-slate-500">{u.phone || "Chưa có SĐT"}</p>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="flex flex-wrap gap-1">
                      {u.roles.map((r) => (
                        <Badge key={r} tone={r.includes("ADMIN") ? "blue" : "slate"}>
                          {r}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 text-xs">
                    <p className="font-semibold text-emerald-700 flex items-center gap-1">
                      <Coins className="h-3.5 w-3.5" /> {u.wallet_balance.toLocaleString("vi-VN")} Xu
                    </p>
                    <p className="text-slate-500">
                      {u.scan_count} scan • {u.request_count} giao rác
                    </p>
                  </td>
                  <td className="py-2.5 pr-3">
                    <Badge tone={u.status === "locked" ? "red" : "green"}>
                      {u.status === "locked" ? "Bị khóa" : "Hoạt động"}
                    </Badge>
                  </td>
                  <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                    <Button size="sm" variant="ghost" onClick={() => openDetail(u)}>
                      <Activity className="h-3.5 w-3.5" /> Chi tiết
                    </Button>
                    <Button
                      size="sm"
                      variant={u.status === "locked" ? "secondary" : "outline"}
                      onClick={() => handleLockClick(u)}
                    >
                      {u.status === "locked" ? (
                        <>
                          <Unlock className="h-3.5 w-3.5" /> Mở khóa
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" /> Khóa
                        </>
                      )}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {lockingUser && (
          <form
            onSubmit={confirmLockUser}
            noValidate
            className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-rose-900">
                  Xác nhận khóa tài khoản: {lockingUser.full_name} ({lockingUser.email})
                </h3>
                <p className="text-xs text-rose-700">
                  Bắt buộc nhập nhận xét / lý do khóa để hệ thống gửi thông báo cho người dùng và lưu Audit Log.
                </p>
              </div>
              <Button type="button" size="sm" variant="ghost" onClick={() => setLockingUser(null)}>
                Đóng
              </Button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                "Spam hoặc tạo nhiều tài khoản ảo",
                "Gian lận điểm thưởng Xu Xanh",
                "Đăng bán sản phẩm vi phạm quy định",
                "Ngôn từ không phù hợp trong Cộng đồng",
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setLockReason(preset);
                    setLockReasonError("");
                  }}
                  className="rounded-full border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-800 hover:bg-rose-100"
                >
                  + {preset}
                </button>
              ))}
            </div>

            <div>
              <Input
                value={lockReason}
                hasError={Boolean(lockReasonError)}
                onChange={(e) => {
                  const v = e.target.value;
                  setLockReason(v);
                  setLockReasonError(
                    v.trim().length < 3 ? "Vui lòng nhập lý do khóa tài khoản (ít nhất 3 ký tự)." : ""
                  );
                }}
                placeholder="Nhập lý do khóa tài khoản * (gửi trực tiếp tới người dùng)"
              />
              <FieldError error={lockReasonError} />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setLockingUser(null)}>
                Hủy
              </Button>
              <Button type="submit" size="sm" variant="danger" disabled={submittingLock}>
                <Lock className="h-3.5 w-3.5" />
                {submittingLock ? "Đang khóa..." : "Xác nhận khóa & Gửi thông báo"}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {selectedUser && (
        <Card className="border-emerald-200 bg-emerald-50/20 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 pb-3">
            <div>
              <h3 className="font-bold text-slate-900">
                Hồ sơ hoạt động: {selectedUser.full_name} (#{selectedUser.id})
              </h3>
              <p className="text-xs text-slate-500">
                Không hiển thị mật khẩu hay nội dung chat riêng tư (tuân thủ bảo mật dữ liệu).
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => setSelectedUser(null)}>
              Đóng
            </Button>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="w-60">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Phân cấp vai trò</label>
              <SelectBox
                value={roleDraft}
                onChange={setRoleDraft}
                searchable={false}
                options={[
                  { value: "USER", label: "Người dân (USER)" },
                  { value: "COLLECTOR", label: "Đơn vị thu gom (COLLECTOR)" },
                  { value: "MODERATOR", label: "Kiểm duyệt viên (MODERATOR)" },
                  { value: "WASTE_MANAGER", label: "Quản lý rác & AI (WASTE_MANAGER)" },
                  { value: "SYSTEM_ADMIN", label: "Quản trị hệ thống (SYSTEM_ADMIN)" },
                  { value: "SUPER_ADMIN", label: "Super Admin (SUPER_ADMIN)" },
                  { value: "ADMIN", label: "ADMIN" },
                ]}
              />
            </div>
            <Button size="sm" onClick={assignRole}>
              Cập nhật vai trò
            </Button>
            {msg && <span className="text-xs font-semibold text-emerald-700">{msg}</span>}
          </div>

          {activity && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                <h4 className="text-xs font-bold uppercase text-slate-500">
                  Lịch sử cộng / trừ Xu (Số dư: {activity.wallet_balance} Xu)
                </h4>
                <div className="max-h-44 space-y-1.5 overflow-y-auto text-xs">
                  {activity.coin_transactions.length === 0 ? (
                    <p className="text-slate-400">Chưa có biến động Xu.</p>
                  ) : (
                    activity.coin_transactions.map((tx) => (
                      <div key={tx.id} className="flex items-center justify-between border-b border-slate-100 pb-1">
                        <span className="truncate max-w-[70%] text-slate-700">
                          {tx.description || tx.transaction_type}
                        </span>
                        <span className={tx.amount >= 0 ? "font-bold text-emerald-700" : "font-bold text-rose-600"}>
                          {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} Xu
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                <h4 className="text-xs font-bold uppercase text-slate-500">
                  Lượt Scan & Giao rác gần đây
                </h4>
                <div className="max-h-44 space-y-1.5 overflow-y-auto text-xs">
                  {activity.recent_requests.map((r) => (
                    <div key={`req-${r.id}`} className="flex justify-between border-b border-slate-100 pb-1">
                      <span>Yêu cầu #{r.id} • {r.collection_point_name}</span>
                      <Badge tone="blue">{r.status}</Badge>
                    </div>
                  ))}
                  {activity.recent_scans.map((s) => (
                    <div key={`scan-${s.id}`} className="flex justify-between border-b border-slate-100 pb-1">
                      <span>AI Scan #{s.id}</span>
                      <Badge tone="green">{s.scan_status}</Badge>
                    </div>
                  ))}
                  {activity.recent_requests.length === 0 && activity.recent_scans.length === 0 && (
                    <p className="text-slate-400">Chưa có lượt scan hoặc giao rác.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function pointMarkerColor(pt: CollectionPoint): string {
  if (pt.verification_status === "REJECTED") return "#64748b"; // Xám
  if (pt.status !== "ACTIVE") return "#e11d48"; // Đỏ: Tạm ngừng
  if (pt.verification_status === "PENDING") return "#d97706"; // Vàng: Chờ xác minh
  return "#059669"; // Xanh: Đang hoạt động
}

export function AdminPointsTab({
  collectors,
  points,
  performance,
  onReload,
}: {
  collectors: CollectorItem[];
  points: CollectionPoint[];
  performance: RecyclerPerformanceItem[];
  onReload: () => Promise<void>;
}) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [subTab, setSubTab] = useState<"points" | "performance">("points");
  const [mapMode, setMapMode] = useState<"google" | "osm">("google");
  const [focusedPointId, setFocusedPointId] = useState<string>(
    points[0] ? String(points[0].id) : ""
  );
  const [showAdd, setShowAdd] = useState(false);
  const [rejectReasons, setRejectReasons] = useState<Record<number, string>>({});

  const [name, setName] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState("21.0368");
  const [lng, setLng] = useState("105.7826");

  const focusedPoint =
    points.find((pt) => String(pt.id) === focusedPointId) || points[0] || null;

  useEffect(() => {
    if (!focusedPointId && points.length > 0) {
      setFocusedPointId(String(points[0].id));
    }
  }, [points, focusedPointId]);

  useEffect(() => {
    if (subTab !== "points" || mapMode !== "osm" || !mapContainerRef.current) return;
    if (!mapRef.current) {
      mapRef.current = L.map(mapContainerRef.current).setView([21.0285, 105.8542], 11);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap",
      }).addTo(mapRef.current);
    }
    const map = mapRef.current;
    const layer = L.layerGroup().addTo(map);
    points.forEach((pt) => {
      const color = pointMarkerColor(pt);
      L.circleMarker([pt.latitude, pt.longitude], {
        radius: 9,
        color: "#ffffff",
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      })
        .bindPopup(`<b>${pt.name}</b><br/>${pt.address}<br/>Trạng thái: ${pt.status} / ${pt.verification_status}`)
        .addTo(layer);
    });
    return () => {
      layer.remove();
    };
  }, [points, subTab, mapMode]);

  useEffect(() => {
    if (mapMode !== "osm" && mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }
  }, [mapMode]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  const verifyCollector = async (id: number, statusVal: "VERIFIED" | "REJECTED") => {
    await apiRequest(`/admin/collectors/${id}/verify`, {
      method: "PATCH",
      body: JSON.stringify({ verification_status: statusVal }),
    });
    await onReload();
  };

  const verifyPoint = async (id: number, statusVal: "VERIFIED" | "REJECTED") => {
    await apiRequest(`/admin/collection-points/${id}/verify`, {
      method: "PATCH",
      body: JSON.stringify({
        verification_status: statusVal,
        reason: rejectReasons[id] || undefined,
      }),
    });
    await onReload();
  };

  const togglePointActive = async (pt: CollectionPoint) => {
    const next = pt.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    await apiRequest(`/admin/collection-points/${pt.id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: next }),
    });
    await onReload();
  };

  const handleCreatePoint = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest("/admin/collection-points", {
      method: "POST",
      body: JSON.stringify({
        name,
        contact_name: contactName || undefined,
        phone: phone || undefined,
        address,
        latitude: Number(lat),
        longitude: Number(lng),
      }),
    });
    setName("");
    setContactName("");
    setPhone("");
    setAddress("");
    setShowAdd(false);
    await onReload();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={subTab === "points" ? "primary" : "outline"}
            onClick={() => setSubTab("points")}
          >
            <MapPin className="h-4 w-4" /> Điểm thu gom & Bản đồ trạng thái
          </Button>
          <Button
            size="sm"
            variant={subTab === "performance" ? "primary" : "outline"}
            onClick={() => setSubTab("performance")}
          >
            <Award className="h-4 w-4" /> Hiệu suất cơ sở (Recycler Performance)
          </Button>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setShowAdd((v) => !v)}>
          <Plus className="h-4 w-4" /> Thêm điểm thu gom
        </Button>
      </div>

      {showAdd && (
        <Card className="border-emerald-200">
          <form onSubmit={handleCreatePoint} className="grid gap-3 sm:grid-cols-2">
            <Input placeholder="Tên cơ sở thu gom *" value={name} onChange={(e) => setName(e.target.value)} required />
            <Input placeholder="Người đại diện" value={contactName} onChange={(e) => setContactName(e.target.value)} />
            <Input placeholder="Số điện thoại" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input placeholder="Địa chỉ chi tiết *" value={address} onChange={(e) => setAddress(e.target.value)} required />
            <Input type="number" step="0.0001" placeholder="Vĩ độ (Latitude)" value={lat} onChange={(e) => setLat(e.target.value)} required />
            <Input type="number" step="0.0001" placeholder="Kinh độ (Longitude)" value={lng} onChange={(e) => setLng(e.target.value)} required />
            <div className="sm:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>Hủy</Button>
              <Button type="submit">Tạo & Xác minh ngay</Button>
            </div>
          </form>
        </Card>
      )}

      {subTab === "points" ? (
        <>
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-sm font-bold text-slate-900">Bản đồ điểm thu gom (Google Maps & Đa điểm)</h3>
                <div className="flex rounded-xl border border-slate-200 p-0.5 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setMapMode("google")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      mapMode === "google" ? "bg-emerald-600 text-white" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Google Maps
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapMode("osm")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      mapMode === "osm" ? "bg-emerald-600 text-white" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Bản đồ đa điểm
                  </button>
                </div>
              </div>

              {mapMode === "google" ? (
                <div className="w-64">
                  <SelectBox
                    size="sm"
                    value={focusedPoint ? String(focusedPoint.id) : ""}
                    onChange={setFocusedPointId}
                    icon={<MapPin className="h-3.5 w-3.5" />}
                    placeholder="Chọn điểm xem trên Google Maps"
                    options={points.map((pt) => ({
                      value: String(pt.id),
                      label: pt.name,
                      hint: pt.verification_status,
                    }))}
                  />
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Hoạt động</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> Chờ xác minh</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-rose-600" /> Tạm ngừng</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Từ chối / Đã ngừng</span>
                </div>
              )}
            </div>

            {mapMode === "google" ? (
              focusedPoint ? (
                <div className="space-y-2">
                  <iframe
                    title="Admin Google Maps GreenLoop"
                    src={`https://maps.google.com/maps?q=${focusedPoint.latitude},${focusedPoint.longitude}&hl=vi&z=15&output=embed`}
                    className="h-72 w-full rounded-xl border border-emerald-100"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50/70 px-3 py-2 text-xs">
                    <span className="font-semibold text-emerald-950 truncate">
                      {focusedPoint.name} — {focusedPoint.address} ({focusedPoint.status} / {focusedPoint.verification_status})
                    </span>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${focusedPoint.latitude},${focusedPoint.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline shrink-0"
                    >
                      Mở trong Google Maps <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ) : (
                <p className="py-8 text-center text-xs text-slate-400">Chưa có điểm thu gom để hiển thị.</p>
              )
            ) : (
              <div ref={mapContainerRef} className="h-72 w-full rounded-xl border border-emerald-100 z-0" />
            )}
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="space-y-3">
              <h3 className="font-bold text-slate-900">Hồ sơ Đơn vị thu gom ({collectors.length})</h3>
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {collectors.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 text-sm">
                    <div>
                      <p className="font-semibold text-slate-900">{c.organization_name}</p>
                      <p className="text-xs text-slate-500">{c.user_name} • {c.user_email}</p>
                      {c.business_license && <p className="text-[11px] text-slate-400">GPKD: {c.business_license}</p>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge tone={c.verification_status === "VERIFIED" ? "green" : c.verification_status === "REJECTED" ? "red" : "amber"}>
                        {c.verification_status}
                      </Badge>
                      {c.verification_status !== "VERIFIED" && (
                        <Button size="sm" onClick={() => verifyCollector(c.id, "VERIFIED")}>
                          <Check className="h-3.5 w-3.5" /> Duyệt
                        </Button>
                      )}
                      {c.verification_status === "PENDING" && (
                        <Button size="sm" variant="outline" onClick={() => verifyCollector(c.id, "REJECTED")}>
                          <XCircle className="h-3.5 w-3.5" /> Từ chối
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="space-y-3">
              <h3 className="font-bold text-slate-900">Danh sách Điểm thu gom ({points.length})</h3>
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {points.map((p) => (
                  <div key={p.id} className="rounded-xl border border-slate-100 p-3 text-sm space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500">{p.address}</p>
                        <p className="text-xs text-slate-400">
                          {p.contact_name ? `ĐD: ${p.contact_name} • ` : ""}{p.phone || "Chưa có SĐT"}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={p.status === "ACTIVE" ? "green" : "red"}>{p.status}</Badge>
                        <Badge tone={p.verification_status === "VERIFIED" ? "blue" : p.verification_status === "REJECTED" ? "slate" : "amber"}>
                          {p.verification_status}
                        </Badge>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {p.verification_status !== "VERIFIED" && (
                        <>
                          <Input
                            placeholder="Lý do (nếu từ chối)..."
                            value={rejectReasons[p.id] || ""}
                            onChange={(e) => setRejectReasons((prev) => ({ ...prev, [p.id]: e.target.value }))}
                            className="h-8 flex-1 text-xs"
                          />
                          <Button size="sm" onClick={() => verifyPoint(p.id, "VERIFIED")}>
                            <Check className="h-3.5 w-3.5" /> Duyệt điểm
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => verifyPoint(p.id, "REJECTED")}>
                            Từ chối
                          </Button>
                        </>
                      )}
                      <Button size="sm" variant="outline" onClick={() => togglePointActive(p)}>
                        {p.status === "ACTIVE" ? (
                          <><PauseCircle className="h-3.5 w-3.5" /> Tạm ngừng</>
                        ) : (
                          <><PlayCircle className="h-3.5 w-3.5" /> Kích hoạt</>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setFocusedPointId(String(p.id));
                          setMapMode("google");
                        }}
                      >
                        <MapPin className="h-3.5 w-3.5" /> Xem trên Google Maps
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      ) : (
        <Card className="space-y-3">
          <h3 className="font-bold text-slate-900">Đánh giá hiệu suất cơ sở thu gom (Recycler Performance)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2 pr-3">Cơ sở thu gom</th>
                  <th className="py-2 pr-3">Yêu cầu đã nhận</th>
                  <th className="py-2 pr-3">Hoàn thành</th>
                  <th className="py-2 pr-3">Tỷ lệ hoàn thành</th>
                  <th className="py-2 pr-3">Khối lượng thu hồi</th>
                  <th className="py-2">Báo cáo vi phạm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {performance.map((row) => (
                  <tr key={row.point_id}>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-slate-900">{row.name}</p>
                      <p className="text-xs text-slate-500">{row.address}</p>
                    </td>
                    <td className="py-2.5 pr-3">{row.total_requests}</td>
                    <td className="py-2.5 pr-3">{row.completed_requests}</td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={row.completion_rate_pct >= 80 ? "green" : "amber"}>
                        {row.completion_rate_pct}%
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-emerald-700">{row.total_recycled_kg} kg</td>
                    <td className="py-2.5">
                      <Badge tone={row.reports_count > 0 ? "red" : "slate"}>{row.reports_count}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
