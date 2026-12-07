import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Bell,
  Brain,
  Coins,
  Flag,
  LayoutDashboard,
  MapPin,
  Recycle,
  RefreshCw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Users,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest } from "@/services/api";
import type { CollectionPoint, Product, Reward } from "@/types";
import { Badge, Button, Card } from "@/components/ui/primitives";
import {
  hasAnyAdminRole,
  type AdminAIScansPayload,
  type AdminAuditLogRow,
  type AdminCollectionRequestRow,
  type AdminReportRow,
  type AdminSystemSettings,
  type AdminUserRow,
  type AdminWasteMaterialRow,
  type AnalyticsOverview,
  type CollectorItem,
  type RecyclerPerformanceItem,
  type WasteIntelligenceData,
} from "./types";
import { AdminOverviewTab } from "./components/AdminOverviewTab";
import { AdminPointsTab, AdminUsersTab } from "./components/AdminUsersPointsTabs";
import { AdminAiTab, AdminWasteTab } from "./components/AdminWasteAiTabs";
import {
  AdminCollectionTab,
  AdminMarketplaceTab,
  AdminRewardsCoinsTab,
} from "./components/AdminOperationsTabs";
import {
  AdminAnalyticsTab,
  AdminModerationTab,
  AdminNotificationsTab,
  AdminSettingsAuditTab,
} from "./components/AdminControlSettingsTabs";

type AdminTabId =
  | "dashboard"
  | "users"
  | "points"
  | "waste"
  | "ai"
  | "marketplace"
  | "collection"
  | "rewards"
  | "moderation"
  | "analytics"
  | "notifications"
  | "settings";

const MENU_GROUPS: {
  group: string;
  items: { id: AdminTabId; label: string; icon: typeof LayoutDashboard }[];
}[] = [
  {
    group: "TỔNG QUAN",
    items: [{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    group: "QUẢN LÝ HỆ THỐNG",
    items: [
      { id: "users", label: "Quản lý người dùng", icon: Users },
      { id: "points", label: "Điểm thu gom", icon: MapPin },
      { id: "waste", label: "Danh mục rác", icon: Recycle },
      { id: "ai", label: "Quản lý AI", icon: Brain },
    ],
  },
  {
    group: "HOẠT ĐỘNG",
    items: [
      { id: "marketplace", label: "Marketplace", icon: ShoppingBag },
      { id: "collection", label: "Giao nhận rác", icon: Truck },
      { id: "rewards", label: "Điểm thưởng & Xu", icon: Coins },
    ],
  },
  {
    group: "KIỂM SOÁT",
    items: [
      { id: "moderation", label: "Kiểm duyệt & Báo cáo", icon: Flag },
      { id: "analytics", label: "Báo cáo & Tác động", icon: BarChart3 },
    ],
  },
  {
    group: "CẤU HÌNH",
    items: [
      { id: "notifications", label: "Thông báo hệ thống", icon: Bell },
      { id: "settings", label: "Phân quyền & Cài đặt", icon: Settings },
    ],
  },
];

export function AdminDashboardPage() {
  const { user } = useAuth();
  const isAdmin = hasAnyAdminRole(user?.roles);

  const [activeTab, setActiveTab] = useState<AdminTabId>("dashboard");
  const [loading, setLoading] = useState(false);

  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [collectors, setCollectors] = useState<CollectorItem[]>([]);
  const [points, setPoints] = useState<CollectionPoint[]>([]);
  const [performance, setPerformance] = useState<RecyclerPerformanceItem[]>([]);
  const [wasteData, setWasteData] = useState<{
    categories: { id: number; name: string }[];
    materials: AdminWasteMaterialRow[];
  }>({ categories: [], materials: [] });
  const [wasteIntel, setWasteIntel] = useState<WasteIntelligenceData | null>(null);
  const [aiPayload, setAiPayload] = useState<AdminAIScansPayload | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [collectionRequests, setCollectionRequests] = useState<AdminCollectionRequestRow[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [coinOverview, setCoinOverview] = useState<{
    summary: { total_issued: number; total_spent: number; total_circulating: number };
    transactions: {
      id: number;
      user_name: string;
      transaction_type: string;
      amount: number;
      description?: string;
      created_at: string;
    }[];
  } | null>(null);
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [broadcastHistory, setBroadcastHistory] = useState<
    { id: number; details: { target_group?: string; count?: number; title?: string }; created_at: string }[]
  >([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRow[]>([]);
  const [settings, setSettings] = useState<AdminSystemSettings | null>(null);

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const results = await Promise.allSettled([
        apiRequest<AnalyticsOverview>("/admin/analytics"),
        apiRequest<AdminUserRow[]>("/admin/users"),
        apiRequest<CollectorItem[]>("/admin/collectors"),
        apiRequest<CollectionPoint[]>("/admin/collection-points"),
        apiRequest<RecyclerPerformanceItem[]>("/admin/recycler-performance"),
        apiRequest<{ categories: { id: number; name: string }[]; materials: AdminWasteMaterialRow[] }>(
          "/admin/waste-materials"
        ),
        apiRequest<WasteIntelligenceData>("/admin/waste-intelligence"),
        apiRequest<AdminAIScansPayload>("/admin/ai-scans"),
        apiRequest<Product[]>("/admin/products"),
        apiRequest<AdminCollectionRequestRow[]>("/admin/collection-requests"),
        apiRequest<Reward[]>("/admin/rewards"),
        apiRequest<typeof coinOverview>("/admin/coin-overview"),
        apiRequest<AdminReportRow[]>("/admin/reports"),
        apiRequest<typeof broadcastHistory>("/admin/notifications/history"),
        apiRequest<AdminAuditLogRow[]>("/admin/audit-logs"),
        apiRequest<AdminSystemSettings>("/admin/settings"),
      ]);

      if (results[0].status === "fulfilled") setAnalytics(results[0].value);
      if (results[1].status === "fulfilled") setUsers(results[1].value);
      if (results[2].status === "fulfilled") setCollectors(results[2].value);
      if (results[3].status === "fulfilled") setPoints(results[3].value);
      if (results[4].status === "fulfilled") setPerformance(results[4].value);
      if (results[5].status === "fulfilled") setWasteData(results[5].value);
      if (results[6].status === "fulfilled") setWasteIntel(results[6].value);
      if (results[7].status === "fulfilled") setAiPayload(results[7].value);
      if (results[8].status === "fulfilled") setProducts(results[8].value);
      if (results[9].status === "fulfilled") setCollectionRequests(results[9].value);
      if (results[10].status === "fulfilled") setRewards(results[10].value);
      if (results[11].status === "fulfilled") setCoinOverview(results[11].value);
      if (results[12].status === "fulfilled") setReports(results[12].value);
      if (results[13].status === "fulfilled") setBroadcastHistory(results[13].value);
      if (results[14].status === "fulfilled") setAuditLogs(results[14].value);
      if (results[15].status === "fulfilled") setSettings(results[15].value);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!isAdmin) {
    return (
      <Card className="text-center text-rose-600 py-10">
        Bạn không có quyền truy cập trang Quản trị GreenLoop (HTTP 403).
      </Card>
    );
  }

  const badgeForTab = (id: AdminTabId): number | null => {
    if (!analytics) return null;
    if (id === "points") {
      const c = analytics.stats.pending_collection_points + analytics.stats.pending_collectors;
      return c > 0 ? c : null;
    }
    if (id === "moderation") return analytics.stats.open_reports > 0 ? analytics.stats.open_reports : null;
    if (id === "ai") return analytics.stats.needs_review_scans > 0 ? analytics.stats.needs_review_scans : null;
    return null;
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-white px-5 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">GreenLoop Admin Workspace</h1>
            <p className="text-xs text-slate-500">
              Quản trị 12 phân hệ: Người dùng, Điểm thu gom, Dữ liệu Rác, AI, Marketplace, Xu Xanh & Audit Log
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {user?.roles.map((r) => (
            <Badge key={r} tone="blue">{r}</Badge>
          ))}
          <Button size="sm" variant="outline" onClick={loadAll} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Đang đồng bộ..." : "Làm mới dữ liệu"}
          </Button>
        </div>
      </div>

      {/* Main Split: Sidebar + Content */}
      <div className="grid gap-6 lg:grid-cols-[250px_1fr] items-start">
        <aside className="rounded-2xl border border-emerald-100 bg-white p-3 shadow-sm space-y-4 lg:sticky lg:top-20">
          {MENU_GROUPS.map((grp) => (
            <div key={grp.group} className="space-y-1">
              <p className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {grp.group}
              </p>
              <div className="space-y-0.5">
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  const countBadge = badgeForTab(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                        active
                          ? "bg-emerald-600 text-white shadow-sm"
                          : "text-slate-700 hover:bg-emerald-50 hover:text-emerald-900"
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Icon className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-emerald-600"}`} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {countBadge !== null && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                            active ? "bg-white/20 text-white" : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {countBadge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        <section className="min-w-0">
          {activeTab === "dashboard" && (
            <AdminOverviewTab analytics={analytics} onNavigateTab={(t) => setActiveTab(t as AdminTabId)} />
          )}
          {activeTab === "users" && <AdminUsersTab users={users} onReload={loadAll} />}
          {activeTab === "points" && (
            <AdminPointsTab collectors={collectors} points={points} performance={performance} onReload={loadAll} />
          )}
          {activeTab === "waste" && (
            <AdminWasteTab
              categories={wasteData.categories}
              materials={wasteData.materials}
              intelligence={wasteIntel}
              onReload={loadAll}
            />
          )}
          {activeTab === "ai" && (
            <AdminAiTab aiPayload={aiPayload} materials={wasteData.materials} onReload={loadAll} />
          )}
          {activeTab === "marketplace" && <AdminMarketplaceTab products={products} onReload={loadAll} />}
          {activeTab === "collection" && (
            <AdminCollectionTab requests={collectionRequests} onReload={loadAll} />
          )}
          {activeTab === "rewards" && (
            <AdminRewardsCoinsTab
              rewards={rewards}
              coinOverview={coinOverview}
              users={users}
              onReload={loadAll}
            />
          )}
          {activeTab === "moderation" && <AdminModerationTab reports={reports} onReload={loadAll} />}
          {activeTab === "analytics" && <AdminAnalyticsTab analytics={analytics} />}
          {activeTab === "notifications" && (
            <AdminNotificationsTab history={broadcastHistory} onReload={loadAll} />
          )}
          {activeTab === "settings" && (
            <AdminSettingsAuditTab settings={settings} auditLogs={auditLogs} onReload={loadAll} />
          )}
        </section>
      </div>
    </div>
  );
}
