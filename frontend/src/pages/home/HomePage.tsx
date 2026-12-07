import { Link } from "react-router-dom";
import { ArrowRight, Camera, Coins, Leaf, MapPin, ShieldAlert, ShoppingBag, Users } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";

const features = [
  {
    title: "1. AI Nhận Diện & Hướng Dẫn",
    desc: "Chụp ảnh rác thải — Vision Model nhận diện vật liệu (PET, HDPE, Carton, Kim loại, Pin nguy hại) và LLM diễn giải quy trình làm sạch đã kiểm duyệt.",
    icon: Camera,
    to: "/ai-scan",
    cta: "Thử AI Scan",
  },
  {
    title: "2. Bản Đồ Điểm Thu Gom",
    desc: "Tìm trạm thu gom đã xác minh gần bạn trên OpenStreetMap, lọc theo loại vật liệu và đặt lịch giao rác hoặc thu gom tận nhà.",
    icon: MapPin,
    to: "/collection",
    cta: "Xem bản đồ",
  },
  {
    title: "3. Tích Xu Xanh & Đổi Quà",
    desc: "Đơn vị thu gom cân thực tế và xác nhận giao dịch minh bạch. Xu Xanh tự động cộng vào ví để đổi voucher đối tác.",
    icon: Coins,
    to: "/rewards",
    cta: "Mở Ví Xu",
  },
];

export function HomePage() {
  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-8 sm:p-12 text-white shadow-lg">
        <div className="max-w-3xl space-y-5">
          <Badge className="bg-emerald-500/30 text-emerald-50 border border-emerald-400/40">
            Smart Recycling & Circular Economy Platform
          </Badge>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Phân loại đúng – Tái chế xanh – Kết nối cộng đồng
          </h1>
          <p className="text-emerald-100 text-base sm:text-lg leading-relaxed">
            GreenLoop kết hợp AI nhận diện rác thải, bản đồ trạm thu gom thời gian thực, ví Xu Xanh minh bạch và chợ đồ tái sử dụng cho lối sống bền vững.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link to="/ai-scan">
              <Button size="lg" className="bg-white text-emerald-800 hover:bg-emerald-50">
                <Camera className="h-5 w-5" />
                Quét rác bằng AI ngay
              </Button>
            </Link>
            <Link to="/collection">
              <Button size="lg" variant="outline" className="border-emerald-300/60 bg-transparent text-white hover:bg-emerald-600/40">
                <MapPin className="h-5 w-5" />
                Tìm điểm thu gom
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-3">
        {features.map((f) => {
          const Icon = f.icon;
          return (
            <Card key={f.title} className="flex flex-col justify-between hover:border-emerald-300 transition">
              <div className="space-y-3">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-bold text-slate-900">{f.title}</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{f.desc}</p>
              </div>
              <Link to={f.to} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800">
                {f.cta} <ArrowRight className="h-4 w-4" />
              </Link>
            </Card>
          );
        })}
      </section>

      <section className="grid gap-6 md:grid-cols-3">
        <Card className="bg-amber-50/70 border-amber-200">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-slate-900">Ưu tiên an toàn rác nguy hại</h3>
              <p className="text-sm text-slate-600 mt-1">
                Pin, ắc quy và rác điện tử luôn hiển thị cảnh báo cách ly và điểm thu hồi chuyên dụng từ bộ quy tắc đã kiểm duyệt.
              </p>
            </div>
          </div>
        </Card>
        <Card>
          <div className="flex items-start gap-3">
            <ShoppingBag className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-slate-900">Chợ đồ cũ & Chat trực tiếp</h3>
              <p className="text-sm text-slate-600 mt-1">
                Đăng bán hoặc trao đổi vật dụng còn tốt, nhắn tin WebSocket trực tiếp với người bán để kéo dài vòng đời sản phẩm.
              </p>
            </div>
          </div>
        </Card>
        <Card>
          <div className="flex items-start gap-3">
            <Users className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-slate-900">Cộng đồng sống xanh</h3>
              <p className="text-sm text-slate-600 mt-1">
                Chia sẻ kinh nghiệm phân loại, thảo luận giải pháp tái chế và lan tỏa thói quen bền vững.
              </p>
            </div>
          </div>
        </Card>
      </section>

      <Card className="bg-emerald-50/60 border-emerald-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Leaf className="h-6 w-6 text-emerald-600" />
          <div>
            <p className="font-bold text-slate-900">Tài khoản Demo sẵn sàng trải nghiệm</p>
            <p className="text-xs text-slate-600">
              User: <code>user@greenloop.vn</code> | Collector: <code>collector@greenloop.vn</code> | Admin: <code>admin@greenloop.vn</code> (Mật khẩu: <code>GreenLoop@123</code>)
            </p>
          </div>
        </div>
        <Link to="/login">
          <Button size="sm">Đăng nhập nhanh</Button>
        </Link>
      </Card>
    </div>
  );
}
