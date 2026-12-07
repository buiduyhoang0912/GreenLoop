export interface CollectorProfile {
  id: number;
  organization_name: string;
  business_license?: string | null;
  description?: string | null;
  verification_status: "PENDING" | "VERIFIED" | "REJECTED";
  verified_at?: string | null;
}

export interface User {
  id: number;
  full_name: string;
  email: string;
  phone?: string | null;
  avatar_url?: string | null;
  status: string;
  roles: string[];
  collector_profile?: CollectorProfile | null;
  created_at: string;
}

export interface SortingGuide {
  id: number;
  material_id: number;
  preparation_steps: string[];
  cleaning_instructions?: string | null;
  packaging_instructions?: string | null;
  safety_warnings: string[];
  disposal_method?: string | null;
  version: number;
  is_active: boolean;
}

export interface WasteMaterial {
  id: number;
  category_id: number;
  material_code: string;
  material_name: string;
  description?: string | null;
  recyclable_status: string;
  safety_level: string;
  status: string;
}

export interface ScanResult {
  id: number;
  material_id?: number | null;
  material_code?: string | null;
  material_name?: string | null;
  detected_label: string;
  confidence_score: number;
  bounding_box?: number[] | null;
  user_confirmed: boolean;
  is_hazardous: boolean;
  sorting_guide?: SortingGuide | null;
  item_guidance?: LLMGuidance | null;
}

export interface ConditionAssessment {
  quality_label: string;
  cleanliness?: string;
  biodegradability?: string;
  hazard_level?: string;
  reusable: boolean;
  notes: string;
}

export interface LLMGuidance {
  product_name?: string | null;
  product_definition?: string | null;
  legal_group?: string | null;
  sub_group_code?: string | null;
  sub_group_name?: string | null;
  biodegradability?: string | null;
  hazard_level?: string | null;
  condition_assessment?: ConditionAssessment | null;
  material_name: string;
  classification: string;
  summary: string;
  sorting_steps: string[];
  safety_warnings: string[];
  preparation_tips: string[];
  collection_advice: string;
  items?: LLMGuidance[];
}

export interface AIScan {
  id: number;
  user_id: number;
  image_url: string;
  model_version: string;
  scan_status: string;
  processing_time_ms: number;
  llm_guidance?: LLMGuidance | null;
  feedback_note?: string | null;
  created_at: string;
  results: ScanResult[];
}

export interface CollectionMaterial {
  id: number;
  material_id: number;
  material_code: string;
  material_name: string;
  accepts_material: boolean;
  indicative_price: number;
  reward_rate: number;
  min_weight: number;
  max_weight: number;
}

export interface CollectionPoint {
  id: number;
  collector_user_id: number;
  name: string;
  contact_name?: string | null;
  address: string;
  latitude: number;
  longitude: number;
  phone?: string | null;
  facebook_url?: string | null;
  description?: string | null;
  opening_hours?: Record<string, string> | null;
  service_radius_km: number;
  status: string;
  verification_status: string;
  distance_km?: number | null;
  materials: CollectionMaterial[];
}

export interface CollectionRequest {
  id: number;
  user_id: number;
  user_name?: string | null;
  collection_point_id: number;
  collection_point_name?: string | null;
  delivery_method: "DROP_OFF" | "PICKUP";
  pickup_address?: string | null;
  scheduled_at?: string | null;
  status: string;
  image_url?: string | null;
  estimated_note?: string | null;
  created_at: string;
  items: {
    id: number;
    material_id: number;
    material_code: string;
    material_name: string;
    estimated_weight: number;
    note?: string | null;
  }[];
  transaction?: {
    id: number;
    status: string;
    actual_weight: number;
    total_coins: number;
    items: {
      id: number;
      material_id: number;
      material_code: string;
      material_name: string;
      actual_weight: number;
      coin_rate: number;
      earned_coins: number;
    }[];
  } | null;
}

export interface Wallet {
  id: number;
  user_id: number;
  balance: number;
  updated_at: string;
}

export interface CoinTransaction {
  id: number;
  transaction_type: "EARN" | "REDEEM" | "ADJUST" | "REFUND";
  amount: number;
  balance_before: number;
  balance_after: number;
  description?: string | null;
  created_at: string;
}

export interface Reward {
  id: number;
  name: string;
  description?: string | null;
  image_url?: string | null;
  coin_cost: number;
  quantity_available: number;
  status: string;
}

export interface VoucherRedemption {
  id: number;
  reward_id: number;
  reward_name: string;
  coin_cost: number;
  voucher_code: string;
  status: string;
  redeemed_at: string;
  expires_at?: string | null;
}

export interface Product {
  id: number;
  seller_id: number;
  seller_name: string;
  category_id: number;
  category_name: string;
  title: string;
  description?: string | null;
  price: number;
  condition: string;
  address?: string | null;
  status: string;
  created_at: string;
  images: { id: number; image_url: string; display_order: number }[];
}

export type ReactionType = "LIKE" | "LOVE" | "GREEN" | "CLAP" | "WOW";

export interface PostMediaItem {
  url: string;
  media_type: "IMAGE" | "VIDEO";
}

export interface Post {
  id: number;
  user_id: number;
  author_name: string;
  author_avatar?: string | null;
  content: string;
  status: string;
  created_at: string;
  images: string[];
  media?: PostMediaItem[];
  likes_count: number;
  comments_count: number;
  liked_by_me: boolean;
  my_reaction?: ReactionType | null;
  reactions_summary?: Record<string, number>;
}

export interface CommentItem {
  id: number;
  post_id: number;
  user_id: number;
  author_name: string;
  author_avatar?: string | null;
  parent_id?: number | null;
  content: string;
  created_at: string;
  likes_count?: number;
  my_reaction?: ReactionType | null;
  reactions_summary?: Record<string, number>;
}

export interface Conversation {
  id: number;
  type: string;
  related_product_id?: number | null;
  related_product_title?: string | null;
  created_at: string;
  members: { user_id: number; full_name: string; last_read_at?: string | null }[];
  last_message?: { id: number; sender_id: number; content: string; created_at: string } | null;
}

export interface ChatMessage {
  id: number;
  conversation_id: number;
  sender_id: number;
  sender_name: string;
  content: string;
  message_type: string;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  content: string;
  reference_type?: string | null;
  reference_id?: number | null;
  is_read: boolean;
  created_at: string;
}
