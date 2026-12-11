import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Droplets,
  History,
  Info,
  Layers,
  MapPin,
  PackageCheck,
  Recycle,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Upload,
  VideoOff,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest } from "@/services/api";
import type { AIScan, LLMGuidance, ScanResult, WasteMaterial } from "@/types";
import { Badge, Button, Card, SelectBox } from "@/components/ui/primitives";

export function AIScanPage() {
  const { user } = useAuth();
  const [materials, setMaterials] = useState<WasteMaterial[]>([]);
  const [history, setHistory] = useState<AIScan[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [currentScan, setCurrentScan] = useState<AIScan | null>(null);
  const [manualCodes, setManualCodes] = useState<Record<number, string>>({});
  const [feedbackNote, setFeedbackNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Camera capture state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    apiRequest<WasteMaterial[]>("/waste/materials").then(setMaterials).catch(() => {});
    if (user) {
      apiRequest<AIScan[]>("/ai/scans").then(setHistory).catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    if (videoRef.current && cameraStream) {
      videoRef.current.srcObject = cameraStream;
    }
  }, [cameraStream, cameraOpen]);

  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cameraStream]);

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      setCameraStream(null);
    }
    setCameraOpen(false);
  };

  const startCamera = async (mode: "environment" | "user" = facingMode) => {
    setError("");
    setMessage("");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError("Trình duyệt không hỗ trợ mở camera trực tiếp. Hãy dùng nút 'Chụp ảnh từ thiết bị' bên dưới.");
      return;
    }
    try {
      if (cameraStream) {
        cameraStream.getTracks().forEach((t) => t.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      setFacingMode(mode);
      setCameraStream(stream);
      setCameraOpen(true);
    } catch {
      setError("Không thể truy cập camera. Vui lòng cấp quyền camera cho trình duyệt hoặc chọn ảnh từ máy.");
      setCameraOpen(false);
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const captured = new File([blob], `camera_${Date.now()}.jpg`, { type: "image/jpeg" });
        setSelectedFile(captured);
        setPreviewUrl(URL.createObjectURL(captured));
        stopCamera();
        setMessage("Đã chụp ảnh! Nhấn 'Nhận diện bằng AI' để phân tích.");
      },
      "image/jpeg",
      0.92
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setError("");
    setMessage("");
  };

  const compressImageForUpload = async (file: File): Promise<File> => {
    if (file.size <= 1.2 * 1024 * 1024) return file;
    return new Promise((resolve) => {
      const img = new Image();
      const objUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const baseName = file.name.replace(/\.[^.]+$/, "") || "scan";
            resolve(new File([blob], `${baseName}.jpg`, { type: "image/jpeg" }));
          },
          "image/jpeg",
          0.85
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        resolve(file);
      };
      img.src = objUrl;
    });
  };

  const handleScan = async () => {
    if (!user) {
      setError("Vui lòng đăng nhập để sử dụng AI Scan và lưu lịch sử.");
      return;
    }
    if (!selectedFile) {
      setError("Vui lòng chọn một ảnh rác để nhận diện.");
      return;
    }
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const uploadFile = await compressImageForUpload(selectedFile);
      const form = new FormData();
      form.append("image", uploadFile);
      const scan = await apiRequest<AIScan>("/ai/scans", { method: "POST", body: form }, true);
      setCurrentScan(scan);
      setHistory((prev) => [scan, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nhận diện thất bại");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmMaterial = async (resultId?: number) => {
    if (!currentScan) return;
    const code = (resultId ? manualCodes[resultId] : undefined) || materials[0]?.material_code || "PET";
    try {
      const updated = await apiRequest<AIScan>(`/ai/scans/${currentScan.id}/confirm`, {
        method: "POST",
        body: JSON.stringify({ result_id: resultId, material_code: code }),
      });
      setCurrentScan(updated);
      setMessage("Đã xác nhận vật liệu và cập nhật hướng dẫn phân loại!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể xác nhận");
    }
  };

  const handleFeedback = async () => {
    if (!currentScan || !feedbackNote.trim()) return;
    try {
      await apiRequest(`/ai/scans/${currentScan.id}/feedback`, {
        method: "POST",
        body: JSON.stringify({ note: feedbackNote }),
      });
      setFeedbackNote("");
      setMessage("Cảm ơn bạn đã báo cáo kết quả giúp cải thiện AI!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không gửi được phản hồi");
    }
  };

  const getGuidanceForResult = (res: ScanResult, idx: number): LLMGuidance | undefined => {
    if (res.item_guidance) return res.item_guidance;
    if (currentScan?.llm_guidance?.items?.[idx]) return currentScan.llm_guidance.items[idx];
    if (idx === 0 && currentScan?.llm_guidance) return currentScan.llm_guidance;
    return undefined;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">AI Nhận Diện Đa Vật Thể & Hướng Dẫn Phân Loại</h1>
          <p className="text-sm text-slate-600">
            Phát hiện tất cả sản phẩm trong ảnh, đánh giá sạch/bẩn & chất lượng, xếp nhóm rác và hướng dẫn xử lý từng món.
          </p>
        </div>
        {!user && (
          <Link to="/login">
            <Button size="sm">Đăng nhập để quét</Button>
          </Link>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4 space-y-4 h-fit">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <Camera className="h-5 w-5 text-emerald-600" />
            Chụp hoặc tải ảnh rác
          </h2>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={cameraOpen ? "primary" : "secondary"}
              size="sm"
              onClick={() => (cameraOpen ? stopCamera() : startCamera(facingMode))}
            >
              {cameraOpen ? <><VideoOff className="h-4 w-4" /> Đóng Camera</> : <><Camera className="h-4 w-4" /> Mở Camera</>}
            </Button>
            <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition">
              <Upload className="h-4 w-4 text-emerald-600" />
              <span>Chọn file ảnh</span>
              <input type="file" accept=".jpg,.jpeg,.png,.webp,image/*" className="hidden" onChange={handleFileChange} />
            </label>
          </div>

          {cameraOpen ? (
            <div className="space-y-2.5">
              <div className="relative overflow-hidden rounded-2xl border-2 border-emerald-400 bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full max-h-72 object-cover"
                />
              </div>
              <div className="flex gap-2">
                <Button type="button" onClick={capturePhoto} className="flex-1">
                  <Camera className="h-4 w-4" /> Chụp ảnh ngay
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => startCamera(facingMode === "environment" ? "user" : "environment")}
                  title="Đổi camera trước/sau"
                >
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
              <canvas ref={canvasRef} className="hidden" />
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 p-5 cursor-pointer hover:bg-emerald-50 transition">
              {previewUrl ? (
                <img src={previewUrl} alt="Preview" className="max-h-64 rounded-xl object-contain" />
              ) : (
                <div className="text-center space-y-2 py-8">
                  <Upload className="mx-auto h-10 w-10 text-emerald-500" />
                  <p className="text-sm font-semibold text-slate-700">Chọn ảnh hoặc dùng nút Mở Camera</p>
                  <p className="text-xs text-slate-500">Hỗ trợ chụp trực tiếp & nhận diện nhiều món đồ cùng lúc</p>
                </div>
              )}
              <input type="file" accept=".jpg,.jpeg,.png,.webp,image/*" capture="environment" className="hidden" onChange={handleFileChange} />
            </label>
          )}

          {error && <p className="text-sm text-rose-600 bg-rose-50 rounded-xl px-3 py-2">{error}</p>}
          {message && <p className="text-sm text-emerald-700 bg-emerald-50 rounded-xl px-3 py-2">{message}</p>}

          <Button onClick={handleScan} disabled={loading || !selectedFile} className="w-full" size="lg">
            <Sparkles className="h-4 w-4" />
            {loading ? "Đang phân tích tất cả sản phẩm..." : "Nhận diện bằng AI"}
          </Button>
        </Card>

        <div className="lg:col-span-8 space-y-4">
          {!currentScan ? (
            <Card className="flex flex-col items-center justify-center py-16 text-center text-slate-500">
              <Sparkles className="h-10 w-10 text-emerald-300 mb-3" />
              <p className="font-medium">
                Danh sách tất cả sản phẩm phát hiện được, đánh giá sạch/bẩn và cách phân loại từng món sẽ hiển thị tại đây.
              </p>
            </Card>
          ) : (
            <>
              <Card className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500">
                      Scan #{currentScan.id} • Model: {currentScan.model_version} • {currentScan.processing_time_ms}ms
                    </p>
                    <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2 mt-0.5">
                      <PackageCheck className="h-5 w-5 text-emerald-600" />
                      Phát hiện {currentScan.results.length} sản phẩm trong ảnh
                    </h2>
                  </div>
                  <Badge tone={currentScan.scan_status === "COMPLETED" ? "green" : "amber"}>
                    {currentScan.scan_status}
                  </Badge>
                </div>

                {currentScan.results.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {currentScan.results.map((res, idx) => {
                      const g = getGuidanceForResult(res, idx);
                      return (
                        <a
                          key={res.id}
                          href={`#scan-item-${res.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 transition"
                        >
                          <span>#{idx + 1}</span>
                          <span>{g?.product_name || res.material_name || res.detected_label}</span>
                          <span className="text-emerald-700">({res.material_code || res.detected_label})</span>
                        </a>
                      );
                    })}
                  </div>
                )}
              </Card>

              {currentScan.results.map((res, idx) => {
                const g = getGuidanceForResult(res, idx);
                const cond = g?.condition_assessment;
                const cleanText = cond?.cleanliness || "Sạch / Khô ráo";
                const isDirty = cleanText.toLowerCase().includes("bẩn") || cleanText.toLowerCase().includes("dầu");
                const steps = g?.sorting_steps?.length ? g.sorting_steps : res.sorting_guide?.preparation_steps || [];
                const warnings = g?.safety_warnings?.length ? g.safety_warnings : res.sorting_guide?.safety_warnings || [];
                const tips = g?.preparation_tips || [];

                return (
                  <Card key={res.id} id={`scan-item-${res.id}`} className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                          Sản phẩm #{idx + 1}
                        </p>
                        <h3 className="text-xl font-extrabold text-slate-900">
                          {g?.product_name || res.material_name || res.detected_label}
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={res.confidence_score >= 0.85 ? "green" : res.confidence_score >= 0.6 ? "amber" : "red"}>
                          Tin cậy: {Math.round(res.confidence_score * 100)}%
                        </Badge>
                        <Badge tone={res.is_hazardous ? "red" : "green"}>
                          {res.material_name || res.detected_label} ({res.material_code || res.detected_label})
                        </Badge>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                          <Info className="h-3.5 w-3.5 text-emerald-600" /> Định nghĩa & Cấu tạo
                        </p>
                        <p className="text-sm text-slate-800 leading-relaxed">
                          {g?.product_definition || `Sản phẩm thuộc nhóm ${res.material_name || res.detected_label}.`}
                        </p>
                        <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] text-slate-600">
                          {(g?.biodegradability || cond?.biodegradability) && (
                            <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5">
                              Phân hủy: <b>{g?.biodegradability || cond?.biodegradability}</b>
                            </span>
                          )}
                          {(g?.hazard_level || cond?.hazard_level) && (
                            <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5">
                              Nguy cơ: <b>{g?.hazard_level || cond?.hazard_level}</b>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                          <Layers className="h-3.5 w-3.5 text-emerald-600" /> Chất lượng & Sạch / Bẩn
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge tone={cond?.reusable ? "blue" : "slate"}>
                            {cond?.quality_label || "Cần kiểm tra thực tế"}
                          </Badge>
                          <Badge tone={isDirty ? "amber" : "green"}>
                            <Droplets className="h-3 w-3 mr-1" />
                            {cleanText}
                          </Badge>
                        </div>
                        {cond?.notes && <p className="text-xs text-slate-600">{cond.notes}</p>}
                        {cond?.reusable && (
                          <Link
                            to="/marketplace"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:underline"
                          >
                            <ShoppingBag className="h-3.5 w-3.5" /> Còn dùng tốt — Đăng bán / trao đổi trên Chợ Đồ Cũ
                          </Link>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                          <Recycle className="h-3.5 w-3.5" /> Phân loại 3 tầng (Luật BVMT 2020 & CV 9368)
                        </p>
                        {g?.sub_group_code && (
                          <Badge tone={res.is_hazardous ? "red" : "green"}>
                            {g.sub_group_code} • {g.sub_group_name || res.material_name}
                          </Badge>
                        )}
                      </div>
                      {g?.legal_group && (
                        <p className="text-xs font-semibold text-emerald-900">
                          Tầng 1 (Pháp lý): {g.legal_group}
                        </p>
                      )}
                      <p className="text-sm text-slate-800">
                        {g?.summary || `Xếp vào nhóm ${res.material_name} (${g?.classification || "CHECK_LOCAL"}).`}
                      </p>
                    </div>

                    {warnings.length > 0 && (
                      <div className="rounded-2xl border border-rose-300 bg-rose-50 p-3.5 flex items-start gap-3">
                        <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="font-bold text-sm text-rose-900">Cảnh báo an toàn</p>
                          {warnings.map((w, i) => (
                            <p key={i} className="text-xs text-rose-800">{w}</p>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 mb-1.5">Cách phân loại & làm sạch</h4>
                        <ul className="space-y-1 text-sm text-slate-700">
                          {steps.map((step, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                              <span>{step}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="space-y-2.5">
                        {tips.length > 0 && (
                          <div>
                            <h4 className="text-sm font-bold text-slate-900 mb-1">Đóng gói & bảo quản</h4>
                            <ul className="list-disc pl-4 text-xs text-slate-600 space-y-1">
                              {tips.map((tip, i) => (
                                <li key={i}>{tip}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 mb-1">Nơi tiếp nhận</h4>
                          <p className="text-xs text-slate-600">
                            {g?.collection_advice || res.sorting_guide?.disposal_method || "Tìm điểm thu gom phù hợp."}
                          </p>
                          <Link
                            to={`/collection?material=${res.material_code || ""}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 mt-1.5 hover:underline"
                          >
                            <MapPin className="h-3.5 w-3.5" /> Tìm điểm thu gom nhận {res.material_code || "loại này"}
                          </Link>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center gap-2">
                      <SelectBox
                        size="sm"
                        value={manualCodes[res.id] || res.material_code || "PET"}
                        onChange={(val) => setManualCodes((prev) => ({ ...prev, [res.id]: val }))}
                        icon={<Layers className="h-3.5 w-3.5" />}
                        className="w-64"
                        options={materials.map((m) => ({
                          value: m.material_code,
                          label: m.material_name,
                          hint: m.material_code,
                        }))}
                      />
                      <Button variant="secondary" size="sm" onClick={() => handleConfirmMaterial(res.id)}>
                        Xác nhận / Chỉnh nhóm rác
                      </Button>
                    </div>
                  </Card>
                );
              })}

              <Card className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Báo cáo nếu AI nhận diện thiếu hoặc sai sản phẩm
                </p>
                <div className="flex gap-2">
                  <input
                    value={feedbackNote}
                    onChange={(e) => setFeedbackNote(e.target.value)}
                    placeholder="Góp ý cho kết quả Scan này..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-sm"
                  />
                  <Button variant="outline" size="sm" onClick={handleFeedback}>
                    Gửi báo lỗi
                  </Button>
                </div>
              </Card>
            </>
          )}
        </div>
      </div>

      {history.length > 0 && (
        <Card className="space-y-3">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <History className="h-5 w-5 text-emerald-600" />
            Lịch sử nhận diện gần đây
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {history.slice(0, 8).map((item) => (
              <button
                key={item.id}
                onClick={() => setCurrentScan(item)}
                className="text-left rounded-xl border border-slate-200 p-3 hover:border-emerald-400 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 truncate">
                    {item.llm_guidance?.product_name || item.results[0]?.material_code || "UNKNOWN"}
                  </span>
                  <Badge tone={item.scan_status === "COMPLETED" ? "green" : "amber"}>
                    {item.results.length} món
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 mt-1 truncate">
                  {item.results.map((r) => r.material_code).join(", ") || item.scan_status}
                </p>
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
