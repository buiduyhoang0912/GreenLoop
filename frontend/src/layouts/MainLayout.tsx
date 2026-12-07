import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Bell,
  Camera,
  CheckCheck,
  Coins,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest } from "@/services/api";
import { routeForNotification } from "@/pages/notifications/NotificationsPage";
import { hasAnyAdminRole } from "@/pages/admin/types";
import type { NotificationItem } from "@/types";
import { Badge, Button } from "@/components/ui/primitives";

const navItems = [
  { to: "/ai-scan", label: "AI Scan", icon: Camera },
  { to: "/collection", label: "Điểm thu gom", icon: MapPin },
  { to: "/rewards", label: "Ví Xu & Quà", icon: Coins },
  { to: "/marketplace", label: "Chợ Đồ Cũ", icon: ShoppingBag },
  { to: "/community", label: "Cộng đồng", icon: Users },
  { to: "/chat", label: "Chat", icon: MessageCircle },
];

export function MainLayout() {
  const { user, logout } = useAuth();
  const isAdminUser = hasAnyAdminRole(user?.roles);
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const userInitials = user?.full_name
    ? user.full_name
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(-2)
        .map((p) => p[0])
        .join("")
        .toUpperCase()
    : "GL";

  const avatarBadge = user ? (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-100 text-[10px] font-bold text-emerald-700">
      {user.avatar_url ? (
        <img src={user.avatar_url} alt={user.full_name} className="h-full w-full object-cover" />
      ) : (
        userInitials
      )}
    </span>
  ) : null;

  const fetchNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      return;
    }
    try {
      const list = await apiRequest<NotificationItem[]>("/notifications");
      setNotifications(list);
    } catch {
      // ignore transient poll errors
    }
  }, [user]);

  useEffect(() => {
    fetchNotifications();
    if (!user) return;
    const id = window.setInterval(fetchNotifications, 8000);
    return () => window.clearInterval(id);
  }, [user, fetchNotifications]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleOpenNotifItem = async (n: NotificationItem) => {
    setNotifOpen(false);
    if (!n.is_read) {
      await apiRequest(`/notifications/${n.id}/read`, { method: "PATCH" }).catch(() => {});
      setNotifications((prev) => prev.map((it) => (it.id === n.id ? { ...it, is_read: true } : it)));
    }
    navigate(routeForNotification(n));
  };

  const handleReadAll = async () => {
    await apiRequest("/notifications/read-all", { method: "PATCH" }).catch(() => {});
    setNotifications((prev) => prev.map((it) => ({ ...it, is_read: true })));
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b border-emerald-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Leaf className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-emerald-950">GreenLoop</span>
              <p className="text-[11px] font-medium text-emerald-600">Smart Recycling Platform</p>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                      isActive
                        ? "bg-emerald-50 text-emerald-700 font-semibold"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              );
            })}
            {isAdminUser && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                    isActive ? "bg-emerald-50 text-emerald-700 font-semibold" : "text-slate-600 hover:bg-slate-50"
                  }`
                }
              >
                <ShieldCheck className="h-4 w-4" />
                Admin
              </NavLink>
            )}
          </nav>

          <div className="hidden lg:flex items-center gap-2.5">
            {user ? (
              <>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !notifOpen;
                      setNotifOpen(next);
                      if (next) fetchNotifications();
                    }}
                    className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition"
                    title="Thông báo"
                  >
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-emerald-100 bg-white p-3 shadow-xl z-50 space-y-2">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <span className="text-sm font-bold text-slate-900">Thông báo ({unreadCount} mới)</span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={handleReadAll}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                          >
                            <CheckCheck className="h-3.5 w-3.5" /> Đọc tất cả
                          </button>
                        )}
                      </div>
                      <div className="max-h-72 overflow-y-auto space-y-1.5">
                        {notifications.length === 0 ? (
                          <p className="py-6 text-center text-xs text-slate-500">Chưa có thông báo nào.</p>
                        ) : (
                          notifications.slice(0, 8).map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => handleOpenNotifItem(n)}
                              className={`w-full text-left rounded-xl p-2.5 text-xs transition ${
                                n.is_read ? "hover:bg-slate-50" : "bg-emerald-50/70 hover:bg-emerald-50"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className={n.is_read ? "font-semibold text-slate-800" : "font-bold text-emerald-950"}>
                                  {n.title}
                                </span>
                                {!n.is_read && <span className="h-2 w-2 rounded-full bg-emerald-600 shrink-0" />}
                              </div>
                              <p className="text-slate-600 line-clamp-2 mt-0.5">{n.content}</p>
                            </button>
                          ))
                        )}
                      </div>
                      <Link
                        to="/notifications"
                        onClick={() => setNotifOpen(false)}
                        className="block border-t border-slate-100 pt-2 text-center text-xs font-semibold text-emerald-700 hover:underline"
                      >
                        Xem tất cả thông báo
                      </Link>
                    </div>
                  )}
                </div>

                <Link
                  to="/profile"
                  className="flex items-center gap-2 rounded-xl border border-slate-200 px-2.5 py-1.5 text-sm hover:bg-slate-50"
                >
                  {avatarBadge}
                  <span className="font-semibold text-slate-800 max-w-[140px] truncate">{user.full_name}</span>
                  <Badge tone="green">{user.roles[0]}</Badge>
                </Link>
                <Button variant="ghost" size="sm" onClick={handleLogout} title="Đăng xuất">
                  <LogOut className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="outline" size="sm">
                    Đăng nhập
                  </Button>
                </Link>
                <Link to="/register">
                  <Button size="sm">Đăng ký</Button>
                </Link>
              </>
            )}
          </div>

          <div className="flex lg:hidden items-center gap-2">
            {user && (
              <Link
                to="/notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-700"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
            )}
            <button
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100"
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="lg:hidden border-t border-emerald-100 bg-white px-4 py-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-emerald-50"
                >
                  <Icon className="h-4 w-4 text-emerald-600" />
                  {item.label}
                </NavLink>
              );
            })}
            {user && (
              <NavLink
                to="/notifications"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-emerald-50"
              >
                <span className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-emerald-600" /> Thông báo
                </span>
                {unreadCount > 0 && <Badge tone="red">{unreadCount}</Badge>}
              </NavLink>
            )}
            {isAdminUser && (
              <NavLink
                to="/admin"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-emerald-50"
              >
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Admin Dashboard
              </NavLink>
            )}
            <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
              {user ? (
                <>
                  <Link to="/profile" onClick={() => setMobileOpen(false)} className="flex-1">
                    <Button variant="outline" className="w-full justify-start" size="sm">
                      {avatarBadge}
                      <span className="truncate">{user.full_name}</span>
                    </Button>
                  </Link>
                  <Button variant="danger" size="sm" onClick={handleLogout}>
                    Đăng xuất
                  </Button>
                </>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="flex-1">
                    <Button variant="outline" className="w-full" size="sm">
                      Đăng nhập
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)} className="flex-1">
                    <Button className="w-full" size="sm">
                      Đăng ký
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-emerald-100 bg-white py-5 text-center text-xs text-slate-500">
        GreenLoop – Phân loại đúng, Tái chế xanh, Kết nối cộng đồng © 2026
      </footer>
    </div>
  );
}
