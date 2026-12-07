import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button, Card, FieldError, Input } from "@/components/ui/primitives";

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"USER" | "COLLECTOR">("USER");
  const [orgName, setOrgName] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    email?: string;
    phone?: string;
    orgName?: string;
    password?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);

  const validate = (field: "fullName" | "email" | "phone" | "orgName" | "password", val: string) => {
    if (field === "fullName") {
      const v = val.trim();
      if (!v) return "Vui lòng nhập họ và tên.";
      if (v.length < 2) return "Họ và tên cần ít nhất 2 ký tự.";
    }
    if (field === "email") {
      const v = val.trim();
      if (!v) return "Vui lòng nhập email.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "Định dạng email chưa đúng.";
    }
    if (field === "phone") {
      const v = val.replace(/\s+/g, "").trim();
      if (v && !/^(\+?\d{9,15})$/.test(v)) return "Số điện thoại không hợp lệ (9-15 chữ số).";
    }
    if (field === "orgName" && role === "COLLECTOR") {
      if (!val.trim()) return "Vui lòng nhập tên đơn vị thu gom.";
    }
    if (field === "password") {
      if (!val) return "Vui lòng nhập mật khẩu.";
      if (val.length < 6) return "Mật khẩu phải có tối thiểu 6 ký tự.";
    }
    return undefined;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const errors = {
      fullName: validate("fullName", fullName),
      email: validate("email", email),
      phone: validate("phone", phone),
      orgName: validate("orgName", orgName),
      password: validate("password", password),
    };
    setFieldErrors(errors);
    if (Object.values(errors).some(Boolean)) {
      return;
    }
    setSubmitting(true);
    try {
      await register({
        full_name: fullName,
        email,
        password,
        phone: phone || undefined,
        role,
        organization_name: role === "COLLECTOR" ? orgName : undefined,
      });
      navigate("/ai-scan");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng ký thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <Card className="space-y-5">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-slate-900">Tạo tài khoản GreenLoop</h1>
          <p className="text-sm text-slate-500 mt-1">Tham gia mạng lưới phân loại và tái chế thông minh</p>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setRole("USER");
                setFieldErrors((prev) => ({ ...prev, orgName: undefined }));
              }}
              className={`rounded-xl border p-2.5 text-sm font-semibold transition ${
                role === "USER" ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-600"
              }`}
            >
              Người dân
            </button>
            <button
              type="button"
              onClick={() => setRole("COLLECTOR")}
              className={`rounded-xl border p-2.5 text-sm font-semibold transition ${
                role === "COLLECTOR" ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-600"
              }`}
            >
              Đơn vị thu gom
            </button>
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Họ và tên</label>
            <Input
              value={fullName}
              hasError={Boolean(fieldErrors.fullName)}
              onChange={(e) => {
                const v = e.target.value;
                setFullName(v);
                setFieldErrors((prev) => ({ ...prev, fullName: validate("fullName", v) }));
              }}
              onBlur={() => setFieldErrors((prev) => ({ ...prev, fullName: validate("fullName", fullName) }))}
              placeholder="Nguyễn Văn A"
            />
            <FieldError error={fieldErrors.fullName} />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Email</label>
            <Input
              type="email"
              value={email}
              hasError={Boolean(fieldErrors.email)}
              onChange={(e) => {
                const v = e.target.value;
                setEmail(v);
                setFieldErrors((prev) => ({ ...prev, email: validate("email", v) }));
              }}
              onBlur={() => setFieldErrors((prev) => ({ ...prev, email: validate("email", email) }))}
              placeholder="you@example.com"
            />
            <FieldError error={fieldErrors.email} />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Số điện thoại</label>
            <Input
              value={phone}
              hasError={Boolean(fieldErrors.phone)}
              onChange={(e) => {
                const v = e.target.value;
                setPhone(v);
                setFieldErrors((prev) => ({ ...prev, phone: validate("phone", v) }));
              }}
              onBlur={() => setFieldErrors((prev) => ({ ...prev, phone: validate("phone", phone) }))}
              placeholder="09xxxxxxxx"
            />
            <FieldError error={fieldErrors.phone} />
          </div>
          {role === "COLLECTOR" && (
            <div className="space-y-1">
              <label className="text-sm font-medium text-slate-700">Tên đơn vị thu gom</label>
              <Input
                value={orgName}
                hasError={Boolean(fieldErrors.orgName)}
                onChange={(e) => {
                  const v = e.target.value;
                  setOrgName(v);
                  setFieldErrors((prev) => ({ ...prev, orgName: validate("orgName", v) }));
                }}
                onBlur={() => setFieldErrors((prev) => ({ ...prev, orgName: validate("orgName", orgName) }))}
                placeholder="Trạm Xanh EcoHub"
              />
              <FieldError error={fieldErrors.orgName} />
            </div>
          )}
          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Mật khẩu (tối thiểu 6 ký tự)</label>
            <Input
              type="password"
              value={password}
              hasError={Boolean(fieldErrors.password)}
              onChange={(e) => {
                const v = e.target.value;
                setPassword(v);
                setFieldErrors((prev) => ({ ...prev, password: validate("password", v) }));
              }}
              onBlur={() => setFieldErrors((prev) => ({ ...prev, password: validate("password", password) }))}
            />
            <FieldError error={fieldErrors.password} />
          </div>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "Đang tạo tài khoản..." : "Đăng ký"}
          </Button>
        </form>

        <p className="text-center text-sm text-slate-600">
          Đã có tài khoản?{" "}
          <Link to="/login" className="font-semibold text-emerald-700 hover:underline">
            Đăng nhập
          </Link>
        </p>
      </Card>
    </div>
  );
}
