import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, CheckCheck, Coins, Gift, MessageCircle, Package, Sparkles, Users } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest } from "@/services/api";
import type { NotificationItem } from "@/types";
import { Badge, Button, Card } from "@/components/ui/primitives";

function iconForType(type: string) {
  switch (type) {
    case "COIN":
      return <Coins className="h-4 w-4 text-emerald-600" />;
    case "REWARD":
      return <Gift className="h-4 w-4 text-amber-600" />;
    case "COLLECTION":
      return <Package className="h-4 w-4 text-emerald-700" />;
    case "CHAT":
      return <MessageCircle className="h-4 w-4 text-sky-600" />;
    case "COMMUNITY":
      return <Users className="h-4 w-4 text-rose-500" />;
    default:
      return <Sparkles className="h-4 w-4 text-emerald-600" />;
  }
}

export function routeForNotification(n: NotificationItem): string {
  switch (n.type) {
    case "CHAT":
      return n.reference_id ? `/chat?c=${n.reference_id}` : "/chat";
    case "COIN":
    case "REWARD":
      return "/rewards";
    case "COLLECTION":
      return "/collection";
    case "COMMUNITY":
      return "/community";
    default:
      if (n.reference_type === "POST") return "/community";
      if (n.reference_type === "PRODUCT") return "/marketplace";
      return "/profile";
  }
}

export function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<"all" | "unread">("all");

  const loadNotifications = async () => {
    if (!user) return;
    const data = await apiRequest<NotificationItem[]>("/notifications");
    setItems(data);
  };

  useEffect(() => {
    loadNotifications().catch(() => {});
  }, [user]);

  if (!user) {
    return (
      <Card className="mx-auto max-w-md text-center py-10 space-y-3">
        <Bell className="mx-auto h-10 w-10 text-emerald-500" />
        <p className="font-semibold">Vui lòng đăng nhập để xem thông báo của bạn</p>
        <Link to="/login"><Button>Đăng nhập</Button></Link>
      </Card>
    );
  }

  const handleOpen = async (n: NotificationItem) => {
    if (!n.is_read) {
      await apiRequest(`/notifications/${n.id}/read`, { method: "PATCH" }).catch(() => {});
    }
    navigate(routeForNotification(n));
  };

  const handleReadAll = async () => {
    await apiRequest("/notifications/read-all", { method: "PATCH" });
    await loadNotifications();
  };

  const visible = filter === "unread" ? items.filter((i) => !i.is_read) : items;
  const unreadCount = items.filter((i) => !i.is_read).length;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Bell className="h-6 w-6 text-emerald-600" /> Trung Tâm Thông Báo
          </h1>
          <p className="text-sm text-slate-600">
            Cập nhật mọi hoạt động liên quan đến tài khoản: đơn thu gom, Xu Xanh, tin nhắn, bình luận & cảm xúc.
          </p>
        </div>
        {unreadCount > 0 && (
          <Button size="sm" variant="secondary" onClick={handleReadAll}>
            <CheckCheck className="h-4 w-4" /> Đánh dấu tất cả đã đọc ({unreadCount})
          </Button>
        )}
      </div>

      <div className="flex gap-2">
        <Button size="sm" variant={filter === "all" ? "primary" : "outline"} onClick={() => setFilter("all")}>
          Tất cả ({items.length})
        </Button>
        <Button size="sm" variant={filter === "unread" ? "primary" : "outline"} onClick={() => setFilter("unread")}>
          Chưa đọc ({unreadCount})
        </Button>
      </div>

      <div className="space-y-2.5">
        {visible.length === 0 ? (
          <Card className="text-center text-slate-500 py-12">Không có thông báo nào.</Card>
        ) : (
          visible.map((n) => (
            <button
              key={n.id}
              onClick={() => handleOpen(n)}
              className={`w-full text-left rounded-2xl border p-4 transition flex items-start gap-3 ${
                n.is_read
                  ? "border-slate-200 bg-white hover:bg-slate-50"
                  : "border-emerald-300 bg-emerald-50/70 hover:bg-emerald-50 shadow-sm"
              }`}
            >
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200">
                {iconForType(n.type)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className={`text-sm ${n.is_read ? "font-semibold text-slate-800" : "font-bold text-emerald-950"}`}>
                    {n.title}
                  </p>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!n.is_read && <span className="h-2 w-2 rounded-full bg-emerald-600" />}
                    <Badge tone={n.is_read ? "slate" : "green"}>{n.type}</Badge>
                  </div>
                </div>
                <p className="text-xs text-slate-600 mt-1">{n.content}</p>
                <p className="text-[11px] text-slate-400 mt-1">{new Date(n.created_at).toLocaleString("vi-VN")}</p>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
