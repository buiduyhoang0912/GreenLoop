export const ADMIN_ROLE_NAMES = [
  "ADMIN",
  "SUPER_ADMIN",
  "SYSTEM_ADMIN",
  "WASTE_MANAGER",
  "MODERATOR",
] as const;

export function hasAnyAdminRole(roles?: string[]): boolean {
  if (!roles) return false;
  return roles.some((r) => (ADMIN_ROLE_NAMES as readonly string[]).includes(r));
}

export interface AdminStats {
  total_users: number;
  active_users: number;
  total_collectors: number;
  pending_collectors: number;
  total_collection_points: number;
  active_collection_points: number;
  pending_collection_points: number;
  total_ai_scans: number;
  needs_review_scans: number;
  completed_transactions: number;
  total_recycled_weight_kg: number;
  total_coins_issued: number;
  total_coins_spent: number;
  total_products: number;
  total_posts: number;
  open_reports: number;
  issue_requests: number;
}

export interface ChartDatum {
  label: string;
  value: number;
}

export interface AnalyticsOverview {
  stats: AdminStats;
  charts: {
    daily_users: ChartDatum[];
    daily_scans: ChartDatum[];
    ai_materials: ChartDatum[];
    recycled_materials: ChartDatum[];
    points_by_status: ChartDatum[];
    coins_flow: ChartDatum[];
  };
  recent_activities: {
    kind: string;
    title: string;
    detail: string;
    created_at: string;
  }[];
  environmental_impact: {
    total_recycled_kg: number;
    completed_dropoffs: number;
    active_participants: number;
    top_materials: { material: string; weight_kg: number }[];
  };
}

export interface AdminUserRow {
  id: number;
  full_name: string;
  email: string;
  phone?: string | null;
  avatar_url?: string | null;
  status: string;
  roles: string[];
  wallet_balance: number;
  scan_count: number;
  request_count: number;
  created_at: string;
}

export interface CollectorItem {
  id: number;
  user_id: number;
  user_name: string;
  user_email: string;
  organization_name: string;
  business_license?: string | null;
  description?: string | null;
  verification_status: string;
}

export interface RecyclerPerformanceItem {
  point_id: number;
  name: string;
  address: string;
  status: string;
  verification_status: string;
  total_requests: number;
  completed_requests: number;
  completion_rate_pct: number;
  total_recycled_kg: number;
  reports_count: number;
}

export interface AdminWasteMaterialRow {
  id: number;
  category_id: number;
  category_name: string;
  material_code: string;
  material_name: string;
  description?: string | null;
  recyclable_status: string;
  safety_level: string;
  status: string;
  active_guide?: {
    id: number;
    preparation_steps: string[];
    cleaning_instructions?: string | null;
    packaging_instructions?: string | null;
    safety_warnings: string[];
    disposal_method?: string | null;
    version: number;
  } | null;
}

export interface WasteIntelligenceData {
  material_insights: {
    material_code: string;
    material_name: string;
    scan_count: number;
    low_confidence_count: number;
    collection_point_count: number;
  }[];
  missing_collection_coverage: {
    material_code: string;
    material_name: string;
    scan_count: number;
  }[];
}

export interface AdminAIScanItem {
  id: number;
  user_id: number;
  user_name: string;
  image_url: string;
  model_version: string;
  scan_status: string;
  processing_time_ms: number;
  feedback_note?: string | null;
  created_at: string;
  detected_label: string;
  material_code?: string | null;
  material_name?: string | null;
  confidence_pct: number;
  confidence_tier: "HIGH" | "MEDIUM" | "LOW";
  user_confirmed: boolean;
  is_hazardous: boolean;
}

export interface AdminAIScansPayload {
  metrics: {
    total_scans: number;
    high_confidence_count: number;
    medium_confidence_count: number;
    low_confidence_count: number;
    hazardous_count: number;
    feedback_count: number;
    confirmed_count: number;
    estimated_accuracy_pct: number;
    confusion_pairs: { pair: string; count: number }[];
  };
  scans: AdminAIScanItem[];
}

export interface AdminCollectionRequestRow {
  id: number;
  user_id: number;
  user_name: string;
  collection_point_id: number;
  collection_point_name: string;
  delivery_method: string;
  pickup_address?: string | null;
  status: string;
  image_url?: string | null;
  estimated_note?: string | null;
  created_at: string;
  estimated_weight_kg: number;
  materials_summary: string;
  actual_weight_kg?: number | null;
  total_coins: number;
}

export interface AdminReportRow {
  id: number;
  reporter_id: number;
  reporter_name: string;
  target_type: string;
  target_id: number;
  reason: string;
  status: string;
  created_at: string;
}

export interface AdminAuditLogRow {
  id: number;
  actor_id?: number | null;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id?: number | null;
  old_value_json?: string | null;
  new_value_json?: string | null;
  created_at: string;
}

export interface AdminSystemSettings {
  site_name: string;
  ai_high_threshold: number;
  ai_medium_threshold: number;
  maintenance_mode: boolean;
  allow_public_registration: boolean;
  default_reward_bonus: number;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = String(v ?? "");
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
