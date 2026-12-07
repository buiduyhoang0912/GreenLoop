import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Coins,
  MapPin,
  Recycle,
  ShoppingBag,
  Users,
} from "lucide-react";
import { Badge, Card } from "@/components/ui/primitives";
import type { AnalyticsOverview, ChartDatum } from "../types";

interface AdminOverviewTabProps {
  analytics: AnalyticsOverview | null;
  onNavigateTab: (tab: string) => void;
}

function MiniBarChart({
  title,
  data,
  unit = "",
  barColor = "bg-emerald-500",
}: {
  title: string;
  data: ChartDatum[];
  unit?: string;
  barColor?: string;
}) {
  const maxVal = Math.max(...data.map((d) => d.value), 1);
  return (
    <Card className="space-y-3">
      <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      {data.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-400">Chưa có dữ liệu phát sinh</p>
      ) : (
        <div className="space-y-2.5">
          {data.map((item) => (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 truncate max-w-[70%]">{item.label}</span>
                <span className="font-bold text-slate-900">
                  {item.value.toLocaleString("vi-VN")}
                  {unit}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all ${barColor}`}
                  style={{ width: `${Math.max(4, Math.round((item.value / maxVal) * 100))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function AdminOverviewTab({ analytics, onNavigateTab }: AdminOverviewTabProps) {
  if (!analytics) {
    return <Card className="py-10 text-center text-sm text-slate-500">Đang tải dữ liệu tổng quan...</Card>;
  }
  const s = analytics.stats;

  const kpis = [
    {
      label: "Tổng người dùng",
      value: s.total_users.toLocaleString("vi-VN"),
      sub: `${s.active_users} đang hoạt động`,
      icon: Users,
      tone: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Điểm thu gom",
      value: s.total_collection_points.toLocaleString("vi-VN"),
      sub: `${s.active_collection_points} trạm đang mở`,
      icon: MapPin,
      tone: "bg-sky-50 text-sky-700",
    },
    {
      label: "Lượt AI nhận diện",
      value: s.total_ai_scans.toLocaleString("vi-VN"),
      sub: `${s.needs_review_scans} cần kiểm tra`,
      icon: Camera,
      tone: "bg-indigo-50 text-indigo-700",
    },
    {
      label: "Rác đã phân loại",
      value: `${s.total_recycled_weight_kg} kg`,
      sub: `${s.completed_transactions} giao dịch hoàn tất`,
      icon: Recycle,
      tone: "bg-teal-50 text-teal-700",
    },
    {
      label: "Bài đăng Marketplace",
      value: s.total_products.toLocaleString("vi-VN"),
      sub: `${s.total_posts} bài Cộng đồng`,
      icon: ShoppingBag,
      tone: "bg-amber-50 text-amber-700",
    },
    {
      label: "Xu Xanh phát hành",
      value: `${s.total_coins_issued.toLocaleString("vi-VN")} Xu`,
      sub: `Đã tiêu ${s.total_coins_spent.toLocaleString("vi-VN")} Xu`,
      icon: Coins,
      tone: "bg-emerald-50 text-emerald-700",
    },
  ];

  const todoQueue = [
    {
      label: "Điểm thu gom & đơn vị chờ duyệt",
      count: s.pending_collection_points + s.pending_collectors,
      tab: "points",
      tone: s.pending_collection_points + s.pending_collectors > 0 ? "amber" : "green",
    },
    {
      label: "Báo cáo vi phạm đang mở",
      count: s.open_reports,
      tab: "moderation",
      tone: s.open_reports > 0 ? "red" : "green",
    },
    {
      label: "Ca AI nhận diện cần kiểm tra / góp ý",
      count: s.needs_review_scans,
      tab: "ai",
      tone: s.needs_review_scans > 0 ? "amber" : "green",
    },
    {
      label: "Yêu cầu giao nhận chờ xử lý / sự cố",
      count: s.issue_requests,
      tab: "collection",
      tone: s.issue_requests > 0 ? "blue" : "green",
    },
  ] as const;

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <Card key={k.label} className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">{k.label}</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">{k.value}</p>
                <p className="mt-0.5 text-xs text-slate-500">{k.sub}</p>
              </div>
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${k.tone}`}>
                <Icon className="h-5 w-5" />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Action Queue + Recent Activities */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" /> Công việc cần xử lý
            </h3>
            <Badge tone="slate">Ưu tiên</Badge>
          </div>
          <div className="space-y-2">
            {todoQueue.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onNavigateTab(item.tab)}
                className="flex w-full items-center justify-between rounded-xl border border-slate-100 px-3.5 py-2.5 text-left text-sm hover:border-emerald-200 hover:bg-emerald-50/40 transition"
              >
                <span className="font-medium text-slate-800">{item.label}</span>
                <span className="flex items-center gap-2">
                  <Badge tone={item.tone}>{item.count}</Badge>
                  <ArrowRight className="h-4 w-4 text-slate-400" />
                </span>
              </button>
            ))}
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Hoạt động gần đây
            </h3>
            <span className="text-xs text-slate-400">Realtime DB</span>
          </div>
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {analytics.recent_activities.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">Chưa có hoạt động nào.</p>
            ) : (
              analytics.recent_activities.map((act, idx) => (
                <div
                  key={`${act.kind}-${idx}`}
                  className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2 text-xs last:border-b-0"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 truncate">{act.title}</p>
                    <p className="text-slate-500 truncate">{act.detail}</p>
                  </div>
                  <Badge tone="slate" className="shrink-0">
                    {act.kind}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Statistical Charts */}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <MiniBarChart
          title="Tỷ lệ nhóm rác AI nhận diện"
          data={analytics.charts.ai_materials}
          unit=" lượt"
          barColor="bg-emerald-500"
        />
        <MiniBarChart
          title="Lượng rác thu gom theo vật liệu"
          data={analytics.charts.recycled_materials}
          unit=" kg"
          barColor="bg-teal-500"
        />
        <MiniBarChart
          title="Điểm thu gom theo trạng thái"
          data={analytics.charts.points_by_status}
          unit=" trạm"
          barColor="bg-sky-500"
        />
        <MiniBarChart
          title="Số lượt AI Scan theo ngày"
          data={analytics.charts.daily_scans}
          unit=" lượt"
          barColor="bg-indigo-500"
        />
        <MiniBarChart
          title="Người dùng đăng ký theo ngày"
          data={analytics.charts.daily_users}
          unit=" TK"
          barColor="bg-emerald-600"
        />
        <MiniBarChart
          title="Lưu lượng Xu Xanh phát hành & sử dụng"
          data={analytics.charts.coins_flow}
          unit=" Xu"
          barColor="bg-amber-500"
        />
      </div>
    </div>
  );
}
