import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Leaf } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button, Card, FieldError, Input } from "@/components/ui/primitives";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const resetEmail = (location.state as { email?: string } | null)?.email;

  const [email, setEmail] = useState(resetEmail || "user@greenloop.vn");
  const [password, setPassword] = useState(resetEmail ? "" : "GreenLoop@123");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  const validateEmail = (val: string) => {
    const v = val.trim();
    if (!v) return "Vui lòng nhập email.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "Định dạng email chưa đúng.";
    return undefined;
  };

  const validatePassword = (val: string) => {
    if (!val) return "Vui lòng nhập mật khẩu.";
    return undefined;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const errors = {
      email: validateEmail(email),
      password: validatePassword(password),
    };
    setFieldErrors(errors);
    if (Object.values(errors).some(Boolean)) {
      return;
    }
    setSubmitting(true);
    try {
      await login(email, password);
      navigate("/ai-scan");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = async (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword("GreenLoop@123");
    setError("");
    setSubmitting(true);
    try {
      const u = await login(demoEmail, "GreenLoop@123");
      if (u.roles.includes("ADMIN")) navigate("/admin");
      else if (u.roles.includes("COLLECTOR")) navigate("/collection");
      else navigate("/ai-scan");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <Card className="space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white">
            <Leaf className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Đăng nhập GreenLoop</h1>
          <p className="text-sm text-slate-500">Tiếp tục hành trình tái chế & tích Xu Xanh</p>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">Email</label>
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
            />
            <FieldError error={fieldErrors.email} />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-slate-700">Mật khẩu</label>
              <Link
                to={email ? `/forgot-password?email=${encodeURIComponent(email)}` : "/forgot-password"}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                Quên mật khẩu?
              </Link>
            </div>
            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                value={password}
                hasError={Boolean(fieldErrors.password)}
                onChange={(e) => {
                  const v = e.target.value;
                  setPassword(v);
                  setFieldErrors((prev) => ({ ...prev, password: validatePassword(v) }));
                }}
                onBlur={() =>
                  setFieldErrors((prev) => ({ ...prev, password: validatePassword(password) }))
                }
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <FieldError error={fieldErrors.password} />
          </div>
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "Đang đăng nhập..." : "Đăng nhập"}
          </Button>
        </form>

        <div className="border-t border-slate-100 pt-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Đăng nhập Demo 1-click</p>
          <div className="grid grid-cols-3 gap-2">
            <Button variant="secondary" size="sm" onClick={() => quickFill("user@greenloop.vn")}>
              User
            </Button>
            <Button variant="secondary" size="sm" onClick={() => quickFill("collector@greenloop.vn")}>
              Collector
            </Button>
            <Button variant="secondary" size="sm" onClick={() => quickFill("admin@greenloop.vn")}>
              Admin
            </Button>
          </div>
        </div>

        <p className="text-center text-sm text-slate-600">
          Chưa có tài khoản?{" "}
          <Link to="/register" className="font-semibold text-emerald-700 hover:underline">
            Đăng ký ngay
          </Link>
        </p>
      </Card>
    </div>
  );
}
