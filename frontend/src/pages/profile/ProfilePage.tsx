import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Camera,
  CheckCircle2,
  Coins,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Phone,
  Recycle,
  ScanLine,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest } from "@/services/api";
import { Badge, Button, Card, FieldError, Input } from "@/components/ui/primitives";
import type { AIScan, CollectionRequest, Wallet } from "@/types";

function getInitials(name?: string | null): string {
  if (!name) return "GL";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fullName, setFullName] = useState(user?.full_name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || "");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [profileErrors, setProfileErrors] = useState<{ fullName?: string; phone?: string }>({});
  const [pwErrors, setPwErrors] = useState<{
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});

  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [scanCount, setScanCount] = useState<number>(0);
  const [requestCount, setRequestCount] = useState<number>(0);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || "");
      setPhone(user.phone || "");
      setAvatarUrl(user.avatar_url || "");
    }
  }, [user]);

  useEffect(() => {
    Promise.allSettled([
      apiRequest<Wallet>("/wallet"),
      apiRequest<AIScan[]>("/ai/scans"),
      apiRequest<CollectionRequest[]>("/collection-requests"),
    ]).then(([walletRes, scansRes, reqsRes]) => {
      if (walletRes.status === "fulfilled") setWalletBalance(walletRes.value.balance ?? 0);
      if (scansRes.status === "fulfilled") setScanCount(scansRes.value.length);
      if (reqsRes.status === "fulfilled") setRequestCount(reqsRes.value.length);
    });
  }, []);

  if (!user) return null;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setProfileMsg(null);
    try {
      const form = new FormData();
      form.append("image", file);
      const uploaded = await apiRequest<{ image_url: string }>("/uploads/image", {
        method: "POST",
        body: form,
      }, true);
      setAvatarUrl(uploaded.image_url);
      await apiRequest("/users/me", {
        method: "PATCH",
        body: JSON.stringify({ avatar_url: uploaded.image_url }),
      });
      await refreshProfile();
      setProfileMsg({ type: "ok", text: "Đã cập nhật ảnh đại diện mới." });
    } catch (err) {
      setProfileMsg({ type: "err", text: (err as Error).message });
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    setProfileMsg(null);
    try {
      setAvatarUrl("");
      await apiRequest("/users/me", {
        method: "PATCH",
        body: JSON.stringify({ avatar_url: "" }),
      });
      await refreshProfile();
      setProfileMsg({ type: "ok", text: "Đã gỡ ảnh đại diện." });
    } catch (err) {
      setProfileMsg({ type: "err", text: (err as Error).message });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const validateFullName = (val: string) => {
    const v = val.trim();
    if (!v) return "Vui lòng nhập họ và tên.";
    if (v.length < 2) return "Họ và tên cần ít nhất 2 ký tự.";
    return undefined;
  };

  const validatePhone = (val: string) => {
    const v = val.replace(/\s+/g, "").trim();
    if (v && !/^(\+?\d{9,15})$/.test(v)) return "Số điện thoại không hợp lệ (9-15 chữ số).";
    return undefined;
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    const errors = {
      fullName: validateFullName(fullName),
      phone: validatePhone(phone),
    };
    setProfileErrors(errors);
    if (Object.values(errors).some(Boolean)) {
      return;
    }
    setSavingProfile(true);
    try {
      await apiRequest("/users/me", {
        method: "PATCH",
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone: phone.trim(),
          avatar_url: avatarUrl,
        }),
      });
      await refreshProfile();
      setProfileMsg({ type: "ok", text: "Đã lưu thông tin cá nhân." });
    } catch (err) {
      setProfileMsg({ type: "err", text: (err as Error).message });
    } finally {
      setSavingProfile(false);
    }
  };

  const validateCurrentPw = (val: string) => {
    if (!val) return "Vui lòng nhập mật khẩu hiện tại.";
    return undefined;
  };

  const validateNewPw = (val: string, cur: string) => {
    if (!val) return "Vui lòng nhập mật khẩu mới.";
    if (val.length < 6) return "Mật khẩu mới phải có tối thiểu 6 ký tự.";
    if (cur && val === cur) return "Mật khẩu mới phải khác mật khẩu hiện tại.";
    return undefined;
  };

  const validateConfirmPw = (val: string, nextPw: string) => {
    if (!val) return "Vui lòng nhập lại mật khẩu mới.";
    if (val !== nextPw) return "Xác nhận mật khẩu mới không khớp.";
    return undefined;
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    const errors = {
      currentPassword: validateCurrentPw(currentPassword),
      newPassword: validateNewPw(newPassword, currentPassword),
      confirmPassword: validateConfirmPw(confirmPassword, newPassword),
    };
    setPwErrors(errors);
    if (Object.values(errors).some(Boolean)) {
      return;
    }
    setChangingPw(true);
    try {
      await apiRequest("/users/me/change-password", {
        method: "POST",
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwErrors({});
      setPwMsg({ type: "ok", text: "Đổi mật khẩu thành công!" });
    } catch (err) {
      setPwMsg({ type: "err", text: (err as Error).message });
    } finally {
      setChangingPw(false);
    }
  };

  const joinedDate = user.created_at
    ? new Date(user.created_at).toLocaleDateString("vi-VN")
    : "";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Hero Banner & Avatar Card */}
      <Card className="overflow-hidden p-0 border-emerald-200">
        <div className="relative h-32 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-500 sm:h-36">
          <div className="absolute -right-8 -top-8 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute left-12 bottom-0 h-24 w-24 rounded-full bg-emerald-300/20 blur-xl" />
        </div>

        <div className="px-6 pb-6">
          <div className="-mt-12 flex flex-col gap-4 sm:-mt-14 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              {/* Avatar Frame */}
              <div className="relative h-24 w-24 shrink-0 sm:h-28 sm:w-28">
                <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-emerald-100 text-2xl font-bold text-emerald-700 ring-4 ring-white shadow-md">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={user.full_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{getInitials(user.full_name)}</span>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingAvatar}
                  title="Đổi ảnh đại diện"
                  className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-white shadow hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Camera className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1 pt-1 sm:pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold text-slate-900">{user.full_name}</h1>
                  {user.roles.map((role) => (
                    <Badge key={role} tone={role === "ADMIN" ? "blue" : "green"}>
                      {role}
                    </Badge>
                  ))}
                </div>
                <p className="text-sm text-slate-500 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-emerald-600" />
                    {user.email}
                  </span>
                  {joinedDate && (
                    <span>Tham gia từ {joinedDate}</span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:pb-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingAvatar}
              >
                <Camera className="h-4 w-4" />
                {uploadingAvatar ? "Đang tải..." : "Tải ảnh đại diện"}
              </Button>
              {avatarUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleRemoveAvatar}
                  disabled={uploadingAvatar}
                  className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-4 w-4" />
                  Gỡ ảnh
                </Button>
              )}
            </div>
          </div>

          {user.collector_profile && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-emerald-50/70 px-4 py-3 text-sm">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <span className="font-semibold text-slate-800">
                    Đơn vị thu gom: {user.collector_profile.organization_name}
                  </span>
                  {user.collector_profile.description && (
                    <p className="text-xs text-slate-500">{user.collector_profile.description}</p>
                  )}
                </div>
              </div>
              <Badge
                tone={
                  user.collector_profile.verification_status === "VERIFIED"
                    ? "green"
                    : user.collector_profile.verification_status === "REJECTED"
                    ? "red"
                    : "amber"
                }
              >
                {user.collector_profile.verification_status}
              </Badge>
            </div>
          )}
        </div>
      </Card>

      {/* Activity Summary Row */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Link to="/rewards" className="block group">
          <Card className="flex items-center justify-between transition group-hover:border-emerald-300 group-hover:shadow">
            <div>
              <p className="text-xs font-medium text-slate-500">Số dư Ví Xu Xanh</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {walletBalance.toLocaleString("vi-VN")} Xu
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Coins className="h-5 w-5" />
            </div>
          </Card>
        </Link>

        <Link to="/ai-scan" className="block group">
          <Card className="flex items-center justify-between transition group-hover:border-emerald-300 group-hover:shadow">
            <div>
              <p className="text-xs font-medium text-slate-500">Lượt AI Scan phân loại</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{scanCount}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
              <ScanLine className="h-5 w-5" />
            </div>
          </Card>
        </Link>

        <Link to="/collection" className="block group">
          <Card className="flex items-center justify-between transition group-hover:border-emerald-300 group-hover:shadow">
            <div>
              <p className="text-xs font-medium text-slate-500">Yêu cầu giao rác</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{requestCount}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Recycle className="h-5 w-5" />
            </div>
          </Card>
        </Link>
      </div>

      {/* Main Forms Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Card 1: Edit Personal Information */}
        <Card className="space-y-5">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <UserIcon className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Thông tin cá nhân</h2>
              <p className="text-xs text-slate-500">Cập nhật tên hiển thị và số điện thoại liên hệ</p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} noValidate className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Email tài khoản
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input value={user.email} disabled className="bg-slate-50 pl-9 text-slate-500" />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Họ và tên
              </label>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={fullName}
                  hasError={Boolean(profileErrors.fullName)}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFullName(v);
                    setProfileErrors((prev) => ({ ...prev, fullName: validateFullName(v) }));
                  }}
                  onBlur={() =>
                    setProfileErrors((prev) => ({ ...prev, fullName: validateFullName(fullName) }))
                  }
                  placeholder="Nhập họ và tên"
                  className="pl-9"
                />
              </div>
              <FieldError error={profileErrors.fullName} />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Số điện thoại
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={phone}
                  hasError={Boolean(profileErrors.phone)}
                  onChange={(e) => {
                    const v = e.target.value;
                    setPhone(v);
                    setProfileErrors((prev) => ({ ...prev, phone: validatePhone(v) }));
                  }}
                  onBlur={() =>
                    setProfileErrors((prev) => ({ ...prev, phone: validatePhone(phone) }))
                  }
                  placeholder="VD: 0912345678"
                  className="pl-9"
                />
              </div>
              <FieldError error={profileErrors.phone} />
            </div>

            {profileMsg && (
              <div
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm ${
                  profileMsg.type === "ok"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-rose-50 text-rose-700"
                }`}
              >
                {profileMsg.type === "ok" && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                <span>{profileMsg.text}</span>
              </div>
            )}

            <Button type="submit" disabled={savingProfile} className="w-full sm:w-auto">
              {savingProfile ? "Đang lưu..." : "Lưu thông tin"}
            </Button>
          </form>
        </Card>

        {/* Card 2: Change Password */}
        <Card className="space-y-5">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Đổi mật khẩu</h2>
              <p className="text-xs text-slate-500">Bảo vệ tài khoản GreenLoop bằng mật khẩu mạnh</p>
            </div>
          </div>

          <form onSubmit={handleChangePassword} noValidate className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Mật khẩu hiện tại
              </label>
              <div className="relative">
                <Input
                  type={showCurrentPw ? "text" : "password"}
                  value={currentPassword}
                  hasError={Boolean(pwErrors.currentPassword)}
                  onChange={(e) => {
                    const v = e.target.value;
                    setCurrentPassword(v);
                    setPwErrors((prev) => ({
                      ...prev,
                      currentPassword: validateCurrentPw(v),
                      newPassword: newPassword ? validateNewPw(newPassword, v) : prev.newPassword,
                    }));
                  }}
                  onBlur={() =>
                    setPwErrors((prev) => ({
                      ...prev,
                      currentPassword: validateCurrentPw(currentPassword),
                    }))
                  }
                  placeholder="Nhập mật khẩu hiện tại"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPw((v) => !v)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  tabIndex={-1}
                >
                  {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <FieldError error={pwErrors.currentPassword} />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Mật khẩu mới (tối thiểu 6 ký tự)
              </label>
              <div className="relative">
                <Input
                  type={showNewPw ? "text" : "password"}
                  value={newPassword}
                  hasError={Boolean(pwErrors.newPassword)}
                  onChange={(e) => {
                    const v = e.target.value;
                    setNewPassword(v);
                    setPwErrors((prev) => ({
                      ...prev,
                      newPassword: validateNewPw(v, currentPassword),
                      confirmPassword: confirmPassword
                        ? validateConfirmPw(confirmPassword, v)
                        : prev.confirmPassword,
                    }));
                  }}
                  onBlur={() =>
                    setPwErrors((prev) => ({
                      ...prev,
                      newPassword: validateNewPw(newPassword, currentPassword),
                    }))
                  }
                  placeholder="Nhập mật khẩu mới"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((v) => !v)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  tabIndex={-1}
                >
                  {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <FieldError error={pwErrors.newPassword} />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Xác nhận mật khẩu mới
              </label>
              <div className="relative">
                <Input
                  type={showConfirmPw ? "text" : "password"}
                  value={confirmPassword}
                  hasError={Boolean(pwErrors.confirmPassword)}
                  onChange={(e) => {
                    const v = e.target.value;
                    setConfirmPassword(v);
                    setPwErrors((prev) => ({
                      ...prev,
                      confirmPassword: validateConfirmPw(v, newPassword),
                    }));
                  }}
                  onBlur={() =>
                    setPwErrors((prev) => ({
                      ...prev,
                      confirmPassword: validateConfirmPw(confirmPassword, newPassword),
                    }))
                  }
                  placeholder="Nhập lại mật khẩu mới"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPw((v) => !v)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  tabIndex={-1}
                >
                  {showConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <FieldError error={pwErrors.confirmPassword} />
            </div>

            {pwMsg && (
              <div
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm ${
                  pwMsg.type === "ok"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-rose-50 text-rose-700"
                }`}
              >
                {pwMsg.type === "ok" && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                <span>{pwMsg.text}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button type="submit" disabled={changingPw} className="w-full sm:w-auto">
                {changingPw ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
              </Button>
              <Link
                to={`/forgot-password?email=${encodeURIComponent(user.email)}`}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                Quên mật khẩu hiện tại? Khôi phục ngay
              </Link>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
