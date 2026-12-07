import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Coins, Gift, Ticket } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest } from "@/services/api";
import type { CoinTransaction, Reward, VoucherRedemption, Wallet } from "@/types";
import { Badge, Button, Card } from "@/components/ui/primitives";

export function RewardsPage() {
  const { user } = useAuth();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [txs, setTxs] = useState<CoinTransaction[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [vouchers, setVouchers] = useState<VoucherRedemption[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const loadData = async () => {
    const rw = await apiRequest<Reward[]>("/rewards");
    setRewards(rw);
    if (user) {
      const [w, t, v] = await Promise.all([
        apiRequest<Wallet>("/wallet"),
        apiRequest<CoinTransaction[]>("/wallet/transactions"),
        apiRequest<VoucherRedemption[]>("/my-vouchers"),
      ]);
      setWallet(w);
      setTxs(t);
      setVouchers(v);
    }
  };

  useEffect(() => {
    loadData().catch(() => {});
  }, [user]);

  const handleRedeem = async (rewardId: number) => {
    setMsg("");
    setErr("");
    try {
      const res = await apiRequest<VoucherRedemption>(`/rewards/${rewardId}/redeem`, { method: "POST" });
      setMsg(`Đổi thành công! Mã voucher của bạn: ${res.voucher_code}`);
      await loadData();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Đổi thưởng thất bại");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Ví Xu Xanh & Cửa Hàng Đổi Quà</h1>
          <p className="text-sm text-slate-600">Tích lũy Xu Xanh từ mỗi lần tái chế và đổi lấy voucher ưu đãi.</p>
        </div>
        {user ? (
          <Card className="py-3 px-5 flex items-center gap-3 bg-emerald-600 text-white border-none">
            <Coins className="h-6 w-6" />
            <div>
              <p className="text-xs text-emerald-100">Số dư hiện tại</p>
              <p className="text-2xl font-extrabold">{wallet?.balance ?? 0} Xu</p>
            </div>
          </Card>
        ) : (
          <Link to="/login">
            <Button>Đăng nhập để xem ví</Button>
          </Link>
        )}
      </div>

      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium">{msg}</div>}
      {err && <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">{err}</div>}

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Gift className="h-5 w-5 text-emerald-600" /> Phần thưởng hiện có
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {rewards.map((r) => (
            <Card key={r.id} className="flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Badge tone="green">{r.coin_cost} Xu</Badge>
                  <span className="text-xs text-slate-500">Còn {r.quantity_available}</span>
                </div>
                <h3 className="font-bold text-slate-900">{r.name}</h3>
                <p className="text-xs text-slate-600">{r.description}</p>
              </div>
              <Button
                size="sm"
                className="w-full"
                disabled={!user || r.quantity_available <= 0 || (wallet ? wallet.balance < r.coin_cost : false)}
                onClick={() => handleRedeem(r.id)}
              >
                Đổi ngay
              </Button>
            </Card>
          ))}
        </div>
      </section>

      {user && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-3">
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <Ticket className="h-5 w-5 text-emerald-600" /> Voucher của tôi
            </h2>
            {vouchers.length === 0 ? (
              <p className="text-sm text-slate-500">Bạn chưa đổi voucher nào.</p>
            ) : (
              <div className="space-y-2.5">
                {vouchers.map((v) => (
                  <div key={v.id} className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                    <div>
                      <p className="font-semibold text-sm text-slate-900">{v.reward_name}</p>
                      <p className="text-xs text-slate-500">Mã: <code className="font-bold text-emerald-800">{v.voucher_code}</code></p>
                    </div>
                    <Badge tone="green">{v.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <h2 className="font-bold text-slate-900">Lịch sử giao dịch Xu</h2>
            {txs.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có giao dịch.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {txs.map((t) => (
                  <div key={t.id} className="flex items-center justify-between border-b border-slate-100 pb-2 text-sm">
                    <div>
                      <p className="font-medium text-slate-800">{t.description || t.transaction_type}</p>
                      <p className="text-xs text-slate-400">{new Date(t.created_at).toLocaleString("vi-VN")}</p>
                    </div>
                    <span className={`font-bold ${t.amount >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      {t.amount >= 0 ? `+${t.amount}` : t.amount} Xu
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
