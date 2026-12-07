import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { apiRequest } from "@/services/api";
import { Button, Card, FieldError, Input } from "@/components/ui/primitives";

type Step = "request" | "reset" | "done";
type Channel = "EMAIL" | "PHONE";

interface ForgotPasswordResult {
  message: string;
  channel: Channel;
  masked_destination: string | null;
  sent: boolean;
  delivery_mode: "gmail_smtp" | "sms_gateway" | "dev_preview" | null;
  preview_otp: string | null;
  reset_token: string | null;
  expires_in_minutes: number;
}

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tokenFromUrl = searchParams.get("token") || "";
  const emailFromUrl = searchParams.get("email") || "";
  const phoneFromUrl = searchParams.get("phone") || "";

  const [channel, setChannel] = useState<Channel>(phoneFromUrl && !emailFromUrl ? "PHONE" : "EMAIL");
  const [step, setStep] = useState<Step>(tokenFromUrl ? "reset" : "request");

  const [email, setEmail] = useState(emailFromUrl);
  const [phone, setPhone] = useState(phoneFromUrl);

  const [otpCode, setOtpCode] = useState("");
  const [resetToken, setResetToken] = useState(tokenFromUrl);
  const [maskedDest, setMaskedDest] = useState<string | null>(null);
  const [deliveryMode, setDeliveryMode] = useState<ForgotPasswordResult["delivery_mode"]>(null);
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    phone?: string;
    otpCode?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});

  const validateEmail = (val: string) => {
    const v = val.trim();
    if (!v) return "Vui lòng nhập địa chỉ Gmail / Email của tài khoản.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "Định dạng email không hợp lệ.";
    return undefined;
  };

  const validatePhone = (val: string) => {
    const v = val.replace(/\s+/g, "").trim();
    if (!v) return "Vui lòng nhập số điện thoại đã đăng ký.";
    if (!/^(\+?\d{9,15})$/.test(v)) return "Số điện thoại phải gồm 9-15 chữ số.";
    return undefined;
  };

  const validateOtp = (val: string) => {
    if (!val.trim()) return "Vui lòng nhập mã OTP.";
    if (val.trim().length < 6) return "Mã OTP phải gồm đủ 6 chữ số.";
    return undefined;
  };

  const validateNewPw = (val: string) => {
    if (!val) return "Vui lòng nhập mật khẩu mới.";
    if (val.length < 6) return "Mật khẩu mới phải có ít nhất 6 ký tự.";
    return undefined;
  };

  const validateConfirmPw = (val: string, pw: string) => {
    if (!val) return "Vui lòng nhập lại mật khẩu mới.";
    if (val !== pw) return "Xác nhận mật khẩu mới không khớp.";
    return undefined;
  };

  useEffect(() => {
    if (tokenFromUrl) {
      setResetToken(tokenFromUrl);
      setStep("reset");
    }
  }, [tokenFromUrl]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [resendCooldown]);

  const activeIdentifier = channel === "EMAIL" ? email.trim() : phone.trim();

  const sendOtpRequest = async () => {
    setError("");
    if (channel === "EMAIL") {
      const emailErr = validateEmail(email);
      setFieldErrors((prev) => ({ ...prev, email: emailErr }));
      if (emailErr) return;
    } else {
      const phoneErr = validatePhone(phone);
      setFieldErrors((prev) => ({ ...prev, phone: phoneErr }));
      if (phoneErr) return;
    }
    setSubmitting(true);
    try {
      const payload =
        channel === "EMAIL"
          ? { channel: "EMAIL", email: email.trim() }
          : { channel: "PHONE", phone: phone.trim() };

      const data = await apiRequest<ForgotPasswordResult>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (!data.masked_destination) {
        setError(
          channel === "EMAIL"
            ? "Không tìm thấy tài khoản nào đăng ký với email này."
            : "Không tìm thấy tài khoản nào gắn với số điện thoại này. Hãy kiểm tra lại hoặc dùng Gmail."
        );
        return;
      }

      setMaskedDest(data.masked_destination);
      setDeliveryMode(data.delivery_mode);
      setPreviewOtp(data.preview_otp);
      setResetToken("");
      setOtpCode("");
      setResendCooldown(30);
      setStep("reset");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể gửi mã OTP khôi phục.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendOtpRequest();
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const usingTokenFallback = Boolean(resetToken.trim() && !otpCode.trim());
    const errors = {
      otpCode: usingTokenFallback ? undefined : validateOtp(otpCode),
      newPassword: validateNewPw(newPassword),
      confirmPassword: validateConfirmPw(confirmPassword, newPassword),
    };
    setFieldErrors((prev) => ({ ...prev, ...errors }));
    if (Object.values(errors).some(Boolean)) {
      return;
    }

    setSubmitting(true);
    try {
      const bodyPayload = usingTokenFallback
        ? {
            reset_token: resetToken.trim(),
            new_password: newPassword,
          }
        : {
            channel,
            identifier: activeIdentifier,
            otp_code: otpCode.trim(),
            new_password: newPassword,
          };

      await apiRequest("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify(bodyPayload),
      });
      setStep("done");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Đặt lại mật khẩu thất bại.";
      if (msg.toLowerCase().includes("expired") || msg.toLowerCase().includes("invalid")) {
        setError("Mã xác nhận không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu mã mới.");
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyOtp = async () => {
    if (!previewOtp) return;
    try {
      await navigator.clipboard.writeText(previewOtp);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <Card className="space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Khôi phục mật khẩu</h1>
          <p className="text-sm text-slate-500">
            {step === "request" && "Chọn nhận mã OTP 6 số qua Gmail hoặc Số điện thoại"}
            {step === "reset" && "Nhập mã OTP 6 số và thiết lập mật khẩu mới"}
            {step === "done" && "Mật khẩu của bạn đã được cập nhật thành công"}
          </p>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
          <div
            className={`flex-1 rounded-full py-1.5 text-center ${
              step === "request"
                ? "bg-emerald-600 text-white"
                : "bg-emerald-100 text-emerald-700"
            }`}
          >
            1. Nhận mã OTP
          </div>
          <div
            className={`flex-1 rounded-full py-1.5 text-center ${
              step === "reset"
                ? "bg-emerald-600 text-white"
                : step === "done"
                ? "bg-emerald-100 text-emerald-700"
                : "bg-slate-100 text-slate-400"
            }`}
          >
            2. Nhập OTP & Đổi MK
          </div>
          <div
            className={`flex-1 rounded-full py-1.5 text-center ${
              step === "done" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-400"
            }`}
          >
            3. Hoàn tất
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        {step === "request" && (
          <form onSubmit={handleRequestSubmit} noValidate className="space-y-4">
            {/* Channel Selector */}
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setChannel("EMAIL");
                  setError("");
                  setFieldErrors({});
                }}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition ${
                  channel === "EMAIL"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Mail className="h-4 w-4" />
                Gửi qua Gmail
              </button>
              <button
                type="button"
                onClick={() => {
                  setChannel("PHONE");
                  setError("");
                  setFieldErrors({});
                }}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition ${
                  channel === "PHONE"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Smartphone className="h-4 w-4" />
                Gửi qua SĐT
              </button>
            </div>

            {channel === "EMAIL" ? (
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-700">Gmail / Email tài khoản</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    type="email"
                    value={email}
                    hasError={Boolean(fieldErrors.email)}
                    onChange={(e) => {
                      const v = e.target.value;
                      setEmail(v);
                      setFieldErrors((prev) => ({ ...prev, email: validateEmail(v) }));
                    }}
                    onBlur={() => setFieldErrors((prev) => ({ ...prev, email: validateEmail(email) }))}
                    placeholder="VD: tenban@gmail.com"
                    className="pl-9"
                  />
                </div>
                <FieldError error={fieldErrors.email} />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-700">Số điện thoại đã đăng ký</label>
                <div className="relative">
                  <Smartphone className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    type="tel"
                    value={phone}
                    hasError={Boolean(fieldErrors.phone)}
                    onChange={(e) => {
                      const v = e.target.value;
                      setPhone(v);
                      setFieldErrors((prev) => ({ ...prev, phone: validatePhone(v) }));
                    }}
                    onBlur={() => setFieldErrors((prev) => ({ ...prev, phone: validatePhone(phone) }))}
                    placeholder="VD: 0912345678"
                    className="pl-9"
                  />
                </div>
                <FieldError error={fieldErrors.phone} />
                <p className="text-[11px] text-slate-500">
                  Số điện thoại phải khớp với số đã lưu trong hồ sơ GreenLoop của bạn.
                </p>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting
                ? "Đang gửi mã OTP..."
                : channel === "EMAIL"
                ? "Gửi mã OTP về Gmail"
                : "Gửi mã OTP về SĐT"}
            </Button>
          </form>
        )}

        {step === "reset" && (
          <form onSubmit={handleResetPassword} noValidate className="space-y-4">
            {maskedDest && deliveryMode !== "dev_preview" && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Đã gửi mã OTP 6 số tới {channel === "EMAIL" ? "Gmail" : "SĐT"} {maskedDest}
                </p>
                <p className="text-emerald-700">
                  Vui lòng kiểm tra {channel === "EMAIL" ? "hộp thư đến (hoặc Spam)" : "tin nhắn SMS"} và nhập mã có hiệu lực 10 phút bên dưới.
                </p>
              </div>
            )}

            {deliveryMode === "dev_preview" && previewOtp && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-amber-600 shrink-0" />
                    Chế độ thử nghiệm (gửi tới {maskedDest})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOtpCode(previewOtp)}
                      className="rounded-lg bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                    >
                      Điền nhanh
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyOtp}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200 hover:bg-amber-100"
                    >
                      <Copy className="h-3 w-3" />
                      {copied ? "Đã chép" : "Copy"}
                    </button>
                  </div>
                </div>
                <div className="rounded-lg bg-white/90 py-2 text-center font-mono text-xl font-bold tracking-[0.35em] text-emerald-700 border border-amber-200">
                  {previewOtp}
                </div>
                <p className="text-[11px] text-amber-800">
                  Server local chưa cấu hình SMTP Gmail / SMS Gateway trong <code>.env</code> nên hiển thị mã mô phỏng tại đây để bạn kiểm thử.
                </p>
              </div>
            )}

            {!resetToken && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-slate-700">Mã OTP (6 chữ số)</label>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || submitting}
                    onClick={sendOtpRequest}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline disabled:text-slate-400 disabled:no-underline"
                  >
                    <RefreshCw className="h-3 w-3" />
                    {resendCooldown > 0 ? `Gửi lại (${resendCooldown}s)` : "Gửi lại mã"}
                  </button>
                </div>
                <Input
                  value={otpCode}
                  hasError={Boolean(fieldErrors.otpCode)}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setOtpCode(v);
                    setFieldErrors((prev) => ({ ...prev, otpCode: validateOtp(v) }));
                  }}
                  onBlur={() =>
                    setFieldErrors((prev) => ({ ...prev, otpCode: validateOtp(otpCode) }))
                  }
                  placeholder="• • • • • •"
                  inputMode="numeric"
                  maxLength={6}
                  className="text-center font-mono text-lg font-bold tracking-[0.4em]"
                />
                <FieldError error={fieldErrors.otpCode} />
              </div>
            )}

            {resetToken && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-700">Token khôi phục</label>
                <Input
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">
                Mật khẩu mới (tối thiểu 6 ký tự)
              </label>
              <div className="relative">
                <Input
                  type={showNewPw ? "text" : "password"}
                  value={newPassword}
                  hasError={Boolean(fieldErrors.newPassword)}
                  onChange={(e) => {
                    const v = e.target.value;
                    setNewPassword(v);
                    setFieldErrors((prev) => ({
                      ...prev,
                      newPassword: validateNewPw(v),
                      confirmPassword: confirmPassword
                        ? validateConfirmPw(confirmPassword, v)
                        : prev.confirmPassword,
                    }));
                  }}
                  onBlur={() =>
                    setFieldErrors((prev) => ({ ...prev, newPassword: validateNewPw(newPassword) }))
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
              <FieldError error={fieldErrors.newPassword} />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">Xác nhận mật khẩu mới</label>
              <div className="relative">
                <Input
                  type={showConfirmPw ? "text" : "password"}
                  value={confirmPassword}
                  hasError={Boolean(fieldErrors.confirmPassword)}
                  onChange={(e) => {
                    const v = e.target.value;
                    setConfirmPassword(v);
                    setFieldErrors((prev) => ({
                      ...prev,
                      confirmPassword: validateConfirmPw(v, newPassword),
                    }));
                  }}
                  onBlur={() =>
                    setFieldErrors((prev) => ({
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
              <FieldError error={fieldErrors.confirmPassword} />
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setError("");
                  setStep("request");
                }}
              >
                <ArrowLeft className="h-4 w-4" />
                Quay lại
              </Button>
              <Button type="submit" className="flex-1" disabled={submitting}>
                {submitting ? "Đang đặt lại..." : "Xác nhận đổi mật khẩu"}
              </Button>
            </div>
          </form>
        )}

        {step === "done" && (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900">Đặt lại mật khẩu thành công!</h2>
              <p className="text-sm text-slate-600">
                Bạn có thể sử dụng mật khẩu mới để đăng nhập vào tài khoản GreenLoop ngay bây giờ.
              </p>
            </div>
            <Button
              className="w-full"
              onClick={() =>
                navigate("/login", {
                  state: { email: channel === "EMAIL" ? email.trim() || undefined : undefined },
                })
              }
            >
              Đăng nhập ngay
            </Button>
          </div>
        )}

        <p className="text-center text-sm text-slate-600 border-t border-slate-100 pt-4">
          Nhớ mật khẩu rồi?{" "}
          <Link to="/login" className="font-semibold text-emerald-700 hover:underline">
            Quay lại đăng nhập
          </Link>
        </p>
      </Card>
    </div>
  );
}
