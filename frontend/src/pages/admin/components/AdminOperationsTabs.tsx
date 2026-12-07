import React, { useState } from "react";
import {
  CheckCircle2,
  Coins,
  Eye,
  EyeOff,
  Gift,
  Plus,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { apiRequest } from "@/services/api";
import type { Product, Reward } from "@/types";
import { Badge, Button, Card, FieldError, Input, SelectBox } from "@/components/ui/primitives";
import type { AdminCollectionRequestRow, AdminUserRow } from "../types";

export function AdminMarketplaceTab({
  products,
  onReload,
}: {
  products: Product[];
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [moderating, setModerating] = useState<{
    product: Product;
    targetStatus: "HIDDEN" | "REJECTED";
  } | null>(null);
  const [modReason, setModReason] = useState("");
  const [modError, setModError] = useState("");
  const [submittingMod, setSubmittingMod] = useState(false);
  const [modFeedback, setModFeedback] = useState("");

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchText =
      !q || p.title.toLowerCase().includes(q) || p.seller_name.toLowerCase().includes(q);
    const matchStatus = !statusFilter || p.status === statusFilter;
    return matchText && matchStatus;
  });

  const restoreProduct = async (id: number) => {
    await apiRequest(`/admin/products/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "AVAILABLE", reason: "Khôi phục hiển thị bởi quản trị viên" }),
    });
    setModFeedback("Đã khôi phục bài đăng và gửi thông báo tới người bán.");
    await onReload();
  };

  const openModeration = (product: Product, targetStatus: "HIDDEN" | "REJECTED") => {
    setModerating({ product, targetStatus });
    setModReason("");
    setModError("");
    setModFeedback("");
  };

  const confirmModeration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moderating) return;
    const cleaned = modReason.trim();
    if (cleaned.length < 3) {
      setModError("Vui lòng nhập lý do ẩn hoặc gỡ bài đăng vi phạm (ít nhất 3 ký tự).");
      return;
    }
    setSubmittingMod(true);
    try {
      await apiRequest(`/admin/products/${moderating.product.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: moderating.targetStatus, reason: cleaned }),
      });
      setModFeedback(
        `Đã ${moderating.targetStatus === "HIDDEN" ? "ẩn tin" : "gỡ vi phạm"} "${moderating.product.title}" và gửi thông báo lý do cho người bán.`
      );
      setModerating(null);
      setModReason("");
      setModError("");
      await onReload();
    } catch (err) {
      setModError(err instanceof Error ? err.message : "Không thể cập nhật trạng thái bài đăng.");
    } finally {
      setSubmittingMod(false);
    }
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-emerald-600" /> Kiểm duyệt bài đăng Marketplace ({filtered.length})
          </h2>
          <p className="text-xs text-slate-500">Ẩn, từ chối tin vi phạm/nguy hại hoặc khôi phục bài đăng hợp lệ.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input
            placeholder="Tìm sản phẩm / người bán..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-56"
          />
          <SelectBox
            value={statusFilter}
            onChange={setStatusFilter}
            searchable={false}
            className="w-44"
            options={[
              { value: "", label: "Tất cả trạng thái" },
              { value: "AVAILABLE", label: "Đang mở (AVAILABLE)" },
              { value: "SOLD", label: "Đã bán (SOLD)" },
              { value: "HIDDEN", label: "Đã ẩn (HIDDEN)" },
              { value: "REJECTED", label: "Từ chối (REJECTED)" },
            ]}
          />
        </div>
      </div>

      {modFeedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" /> {modFeedback}
        </div>
      )}

      {moderating && (
        <form
          onSubmit={confirmModeration}
          noValidate
          className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-rose-900">
                {moderating.targetStatus === "HIDDEN" ? "Ẩn bài đăng" : "Gỡ bài đăng vi phạm"}:{" "}
                {moderating.product.title} (#{moderating.product.id})
              </h3>
              <p className="text-xs text-rose-700">
                Bắt buộc nhập lý do vi phạm để hệ thống thông báo trực tiếp cho người bán ({moderating.product.seller_name}).
              </p>
            </div>
            <Button type="button" size="sm" variant="ghost" onClick={() => setModerating(null)}>
              Đóng
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              "Sản phẩm chứa chất thải nguy hại cấm tự mua bán",
              "Hình ảnh hoặc mô tả tình trạng không đúng thực tế",
              "Địa chỉ giao dịch hoặc giá bán không hợp lệ",
              "Tin đăng trùng lặp / spam nội dung",
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setModReason(preset);
                  setModError("");
                }}
                className="rounded-full border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-800 hover:bg-rose-100"
              >
                + {preset}
              </button>
            ))}
          </div>

          <div>
            <Input
              value={modReason}
              hasError={Boolean(modError)}
              onChange={(e) => {
                const v = e.target.value;
                setModReason(v);
                setModError(
                  v.trim().length < 3 ? "Vui lòng nhập lý do ẩn hoặc gỡ bài đăng vi phạm (ít nhất 3 ký tự)." : ""
                );
              }}
              placeholder="Nhập lý do vi phạm / ẩn tin * (gửi thông báo tới người đăng)"
            />
            <FieldError error={modError} />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setModerating(null)}>
              Hủy
            </Button>
            <Button type="submit" size="sm" variant="danger" disabled={submittingMod}>
              {submittingMod ? "Đang xử lý..." : "Xác nhận & Gửi thông báo"}
            </Button>
          </div>
        </form>
      )}

      <div className="space-y-2.5">
        {filtered.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-sm">
            <div className="flex items-center gap-3 min-w-0">
              {p.images[0] && (
                <img src={p.images[0].image_url} alt={p.title} className="h-12 w-12 rounded-lg object-cover border border-slate-200 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">
                  #{p.id} • {p.title} — <span className="text-emerald-700">{p.price.toLocaleString("vi-VN")} đ</span>
                </p>
                <p className="text-xs text-slate-500 truncate">
                  Người bán: {p.seller_name} • {p.category_name} • {p.address || "Không có địa chỉ"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={p.status === "AVAILABLE" ? "green" : p.status === "HIDDEN" || p.status === "REJECTED" ? "red" : "slate"}>
                {p.status}
              </Badge>
              {p.status === "AVAILABLE" ? (
                <>
                  <Button size="sm" variant="outline" onClick={() => openModeration(p, "HIDDEN")}>
                    <EyeOff className="h-3.5 w-3.5" /> Ẩn tin
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => openModeration(p, "REJECTED")}>
                    Gỡ vi phạm
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => restoreProduct(p.id)}>
                  <Eye className="h-3.5 w-3.5" /> Khôi phục
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function AdminCollectionTab({
  requests,
  onReload,
}: {
  requests: AdminCollectionRequestRow[];
  onReload: () => Promise<void>;
}) {
  const [statusFilter, setStatusFilter] = useState("");
  const [statusDrafts, setStatusDrafts] = useState<Record<number, string>>({});

  const filtered = requests.filter((r) => !statusFilter || r.status === statusFilter);

  const handleUpdateStatus = async (req: AdminCollectionRequestRow) => {
    const nextStatus = statusDrafts[req.id] || req.status;
    await apiRequest(`/admin/collection-requests/${req.id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: nextStatus, note: "Admin xử lý / điều phối ngoại lệ" }),
    });
    await onReload();
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Truck className="h-5 w-5 text-emerald-600" /> Giám sát Giao nhận & Chuyển giao rác ({filtered.length})
          </h2>
          <p className="text-xs text-slate-500">Theo dõi các yêu cầu tự mang đến trạm / thu gom tận nhà và xử lý đơn treo.</p>
        </div>
        <SelectBox
          value={statusFilter}
          onChange={setStatusFilter}
          searchable={false}
          className="w-48"
          options={[
            { value: "", label: "Tất cả trạng thái" },
            { value: "PENDING", label: "Chờ xác nhận (PENDING)" },
            { value: "CONFIRMED", label: "Đã xác nhận (CONFIRMED)" },
            { value: "IN_TRANSIT", label: "Đang vận chuyển" },
            { value: "COMPLETED", label: "Hoàn thành (COMPLETED)" },
            { value: "CANCELLED", label: "Đã hủy (CANCELLED)" },
          ]}
        />
      </div>

      <div className="space-y-2.5">
        {filtered.map((req) => (
          <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-sm">
            <div className="flex items-center gap-3 min-w-0">
              {req.image_url && (
                <img src={req.image_url} alt="Ảnh giao rác" className="h-12 w-12 rounded-lg object-cover border border-slate-200 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">
                  #{req.id} • {req.user_name} → {req.collection_point_name}
                </p>
                <p className="text-xs text-slate-600">
                  {req.delivery_method === "PICKUP" ? "Thu gom tại nhà" : "Tự mang đến trạm"} • {req.materials_summary || `${req.estimated_weight_kg} kg`}
                  {req.actual_weight_kg ? ` • Thực tế: ${req.actual_weight_kg} kg (+${req.total_coins} Xu)` : ""}
                </p>
                {req.pickup_address && <p className="text-xs text-slate-400">Địa chỉ: {req.pickup_address}</p>}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={req.status === "COMPLETED" ? "green" : req.status === "CANCELLED" ? "red" : "amber"}>
                {req.status}
              </Badge>
              <SelectBox
                size="sm"
                value={statusDrafts[req.id] || req.status}
                onChange={(val) => setStatusDrafts((prev) => ({ ...prev, [req.id]: val }))}
                searchable={false}
                className="w-40"
                options={[
                  { value: "PENDING", label: "PENDING" },
                  { value: "CONFIRMED", label: "CONFIRMED" },
                  { value: "IN_TRANSIT", label: "IN_TRANSIT" },
                  { value: "COMPLETED", label: "COMPLETED" },
                  { value: "CANCELLED", label: "CANCELLED" },
                ]}
              />
              <Button size="sm" variant="outline" onClick={() => handleUpdateStatus(req)}>
                Cập nhật
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function AdminRewardsCoinsTab({
  rewards,
  coinOverview,
  users,
  onReload,
}: {
  rewards: Reward[];
  coinOverview: {
    summary: { total_issued: number; total_spent: number; total_circulating: number };
    transactions: { id: number; user_name: string; transaction_type: string; amount: number; description?: string; created_at: string }[];
  } | null;
  users: AdminUserRow[];
  onReload: () => Promise<void>;
}) {
  const [showAddReward, setShowAddReward] = useState(false);
  const [rewardName, setRewardName] = useState("");
  const [rewardDesc, setRewardDesc] = useState("");
  const [rewardCost, setRewardCost] = useState("100");
  const [rewardQty, setRewardQty] = useState("20");

  const [adjustUserId, setAdjustUserId] = useState(String(users[0]?.id || ""));
  const [adjustAmount, setAdjustAmount] = useState("10");
  const [adjustReason, setAdjustReason] = useState("");
  const [msg, setMsg] = useState("");

  const handleCreateReward = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest("/admin/rewards", {
      method: "POST",
      body: JSON.stringify({
        name: rewardName,
        description: rewardDesc,
        coin_cost: Number(rewardCost),
        quantity_available: Number(rewardQty),
      }),
    });
    setRewardName("");
    setRewardDesc("");
    setShowAddReward(false);
    setMsg("Đã thêm quà đổi thưởng mới.");
    await onReload();
  };

  const handleAdjustCoins = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest("/admin/coins/adjust", {
      method: "POST",
      body: JSON.stringify({
        user_id: Number(adjustUserId),
        amount: Number(adjustAmount),
        reason: adjustReason,
      }),
    });
    setAdjustReason("");
    setMsg("Đã điều chỉnh Xu và ghi vào Audit Log.");
    await onReload();
  };

  return (
    <div className="space-y-5">
      {coinOverview && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <p className="text-xs text-slate-500">Tổng Xu đã phát hành</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-700">
              {coinOverview.summary.total_issued.toLocaleString("vi-VN")} Xu
            </p>
          </Card>
          <Card>
            <p className="text-xs text-slate-500">Tổng Xu đã đổi quà</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-600">
              {coinOverview.summary.total_spent.toLocaleString("vi-VN")} Xu
            </p>
          </Card>
          <Card>
            <p className="text-xs text-slate-500">Xu đang lưu hành trong các ví</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {coinOverview.summary.total_circulating.toLocaleString("vi-VN")} Xu
            </p>
          </Card>
        </div>
      )}

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" /> {msg}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <Gift className="h-4 w-4 text-emerald-600" /> Danh mục Quà đổi thưởng ({rewards.length})
            </h3>
            <Button size="sm" variant="secondary" onClick={() => setShowAddReward((v) => !v)}>
              <Plus className="h-3.5 w-3.5" /> Thêm quà
            </Button>
          </div>

          {showAddReward && (
            <form onSubmit={handleCreateReward} className="grid gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50/40 p-3">
              <Input placeholder="Tên quà / voucher *" value={rewardName} onChange={(e) => setRewardName(e.target.value)} required />
              <Input placeholder="Mô tả quà" value={rewardDesc} onChange={(e) => setRewardDesc(e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <Input type="number" min={1} placeholder="Số Xu đổi" value={rewardCost} onChange={(e) => setRewardCost(e.target.value)} required />
                <Input type="number" min={1} placeholder="Số lượng" value={rewardQty} onChange={(e) => setRewardQty(e.target.value)} required />
              </div>
              <Button type="submit" size="sm">Lưu quà tặng</Button>
            </form>
          )}

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {rewards.map((rw) => (
              <div key={rw.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">{rw.name}</p>
                  <p className="text-xs text-slate-500">
                    {rw.coin_cost} Xu • Còn {rw.quantity_available} suất
                  </p>
                </div>
                <Badge tone={rw.status === "ACTIVE" ? "green" : "slate"}>{rw.status}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-4">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <Coins className="h-4 w-4 text-amber-600" /> Điều chỉnh Xu có lý do & Nhật ký
          </h3>
          <form onSubmit={handleAdjustCoins} className="space-y-2.5">
            <SelectBox
              value={adjustUserId}
              onChange={setAdjustUserId}
              options={users.map((u) => ({
                value: String(u.id),
                label: `${u.full_name} (${u.email})`,
                hint: `${u.wallet_balance} Xu`,
              }))}
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="number"
                placeholder="Số Xu (+ hoặc -)"
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(e.target.value)}
                required
              />
              <Input
                placeholder="Lý do điều chỉnh *"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                required
              />
            </div>
            <Button type="submit" size="sm">Xác nhận điều chỉnh Xu</Button>
          </form>

          <div className="border-t border-slate-100 pt-3 space-y-1.5 max-h-48 overflow-y-auto text-xs">
            <p className="font-bold uppercase text-slate-400">Giao dịch Xu gần nhất</p>
            {(coinOverview?.transactions || []).map((tx) => (
              <div key={tx.id} className="flex items-center justify-between border-b border-slate-100 pb-1">
                <span className="truncate max-w-[70%] text-slate-700">
                  <strong>{tx.user_name}</strong>: {tx.description || tx.transaction_type}
                </span>
                <span className={tx.amount >= 0 ? "font-bold text-emerald-700" : "font-bold text-rose-600"}>
                  {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} Xu
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
