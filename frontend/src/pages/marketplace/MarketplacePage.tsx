import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Camera,
  ImagePlus,
  Layers,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest } from "@/services/api";
import type { Product } from "@/types";
import { Badge, Button, Card, FieldError, Input, SelectBox } from "@/components/ui/primitives";

interface ProductCategory {
  id: number;
  name: string;
}

const CONDITION_OPTIONS = [
  { value: "LIKE_NEW", label: "Như mới (95-99%)" },
  { value: "GOOD", label: "Còn tốt, dùng bình thường" },
  { value: "FAIR", label: "Đã sử dụng, có trầy xước nhẹ" },
  { value: "FOR_PARTS", label: "Hỏng nhẹ / Bán linh kiện" },
];

function conditionLabel(cond: string): string {
  return CONDITION_OPTIONS.find((c) => c.value === cond)?.label || cond;
}

export function MarketplacePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [catId, setCatId] = useState<number>(1);
  const [condition, setCondition] = useState("GOOD");
  const [desc, setDesc] = useState("");
  const [address, setAddress] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [urlDraft, setUrlDraft] = useState("");
  const [uploadingImages, setUploadingImages] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    title?: string;
    price?: string;
    address?: string;
    desc?: string;
    images?: string;
    urlDraft?: string;
  }>({});

  const validateField = (
    field: "title" | "price" | "address" | "desc" | "images",
    value: string | string[]
  ): string | undefined => {
    if (field === "title") {
      const v = String(value).trim();
      if (!v) return "Vui lòng nhập tên sản phẩm.";
      if (v.length < 2) return "Tên sản phẩm cần ít nhất 2 ký tự.";
      return undefined;
    }
    if (field === "price") {
      const raw = String(value).trim();
      if (!raw) return "Vui lòng nhập giá bán.";
      const num = Number(raw);
      if (Number.isNaN(num) || num <= 0) return "Giá bán phải là số lớn hơn 0 VNĐ.";
      return undefined;
    }
    if (field === "address") {
      const v = String(value).trim();
      if (!v) return "Vui lòng nhập địa chỉ giao dịch.";
      if (v.length < 5) return "Địa chỉ cần rõ ràng (ít nhất 5 ký tự).";
      return undefined;
    }
    if (field === "desc") {
      const v = String(value).trim();
      if (!v) return "Vui lòng nhập mô tả tình trạng sản phẩm.";
      if (v.length < 5) return "Mô tả tình trạng cần ít nhất 5 ký tự.";
      return undefined;
    }
    if (field === "images") {
      const arr = Array.isArray(value) ? value : [];
      if (arr.length === 0) return "Vui lòng chọn hoặc thêm ít nhất 1 ảnh sản phẩm.";
      return undefined;
    }
    return undefined;
  };

  const [activeImageByProduct, setActiveImageByProduct] = useState<Record<number, number>>({});

  const loadProducts = async (queryText: string = search, selectedCat: string = categoryId) => {
    const params = new URLSearchParams();
    if (queryText.trim()) params.set("q", queryText.trim());
    if (selectedCat) params.set("category_id", selectedCat);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return apiRequest<Product[]>(`/products${qs}`);
  };

  useEffect(() => {
    apiRequest<ProductCategory[]>("/product-categories")
      .then((cats) => {
        setCategories(cats);
        if (cats.length > 0) setCatId(cats[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    const delay = search.trim() ? 180 : 0;
    const timer = window.setTimeout(() => {
      loadProducts(search, categoryId)
        .then((data) => {
          if (!cancelled) setProducts(data);
        })
        .catch(() => {});
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [search, categoryId]);

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingImages(true);
    setFormError("");
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        const form = new FormData();
        form.append("image", file);
        const res = await apiRequest<{ image_url: string }>(
          "/uploads/image",
          { method: "POST", body: form },
          true
        );
        uploadedUrls.push(res.image_url);
      }
      const nextUrls = [...imageUrls, ...uploadedUrls];
      setImageUrls(nextUrls);
      setFieldErrors((prev) => ({ ...prev, images: validateField("images", nextUrls) }));
    } catch (err) {
      setFieldErrors((prev) => ({
        ...prev,
        images: err instanceof Error ? err.message : "Tải ảnh thất bại",
      }));
    } finally {
      setUploadingImages(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleAddImageUrl = () => {
    const cleaned = urlDraft.trim();
    if (!cleaned) {
      setFieldErrors((prev) => ({ ...prev, urlDraft: "Vui lòng nhập đường dẫn ảnh trước khi thêm." }));
      return;
    }
    if (!/^https?:\/\/.+/i.test(cleaned) && !cleaned.startsWith("/")) {
      setFieldErrors((prev) => ({
        ...prev,
        urlDraft: "Link ảnh không hợp lệ (cần bắt đầu bằng http:// hoặc https://).",
      }));
      return;
    }
    const nextUrls = [...imageUrls, cleaned];
    setImageUrls(nextUrls);
    setUrlDraft("");
    setFieldErrors((prev) => ({
      ...prev,
      urlDraft: undefined,
      images: validateField("images", nextUrls),
    }));
  };

  const handleRemoveImage = (idx: number) => {
    const nextUrls = imageUrls.filter((_, i) => i !== idx);
    setImageUrls(nextUrls);
    setFieldErrors((prev) => ({ ...prev, images: validateField("images", nextUrls) }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    const errors = {
      title: validateField("title", title),
      price: validateField("price", price),
      address: validateField("address", address),
      desc: validateField("desc", desc),
      images: validateField("images", imageUrls),
    };
    setFieldErrors(errors);
    if (Object.values(errors).some(Boolean)) {
      return;
    }

    const parsedPrice = Number(price);
    setSubmitting(true);
    try {
      await apiRequest("/products", {
        method: "POST",
        body: JSON.stringify({
          category_id: catId,
          title: title.trim(),
          description: desc.trim(),
          price: parsedPrice,
          condition,
          address: address.trim(),
          image_urls: imageUrls,
        }),
      });
      setTitle("");
      setPrice("");
      setCondition("GOOD");
      setDesc("");
      setAddress("");
      setImageUrls([]);
      setUrlDraft("");
      setFieldErrors({});
      setShowCreate(false);
      setProducts(await loadProducts());
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Không thể đăng bán sản phẩm.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkSold = async (productId: number) => {
    await apiRequest(`/products/${productId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "SOLD" }),
    });
    setProducts(await loadProducts());
  };

  const handleChatSeller = async (product: Product) => {
    if (!user) {
      navigate("/login");
      return;
    }
    const conv = await apiRequest<{ id: number }>("/conversations", {
      method: "POST",
      body: JSON.stringify({
        recipient_id: product.seller_id,
        type: "MARKETPLACE",
        related_product_id: product.id,
      }),
    });
    navigate(`/chat?c=${conv.id}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Chợ Đồ Tái Sử Dụng (Marketplace)</h1>
          <p className="text-sm text-slate-600">
            Đăng bán, trao đổi đồ cũ còn tốt và nhắn tin trực tiếp với người bán.
          </p>
        </div>
        {user && (
          <Button
            onClick={() => {
              setFormError("");
              setShowCreate(!showCreate);
            }}
          >
            <Plus className="h-4 w-4" /> Đăng bán sản phẩm
          </Button>
        )}
      </div>

      {showCreate && (
        <Card className="space-y-4 border-emerald-200">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-lg font-bold text-slate-900">Đăng bán sản phẩm đồ cũ</h2>
            <p className="text-xs text-slate-500">
              Các trường đánh dấu <span className="text-rose-600 font-semibold">*</span> đều bắt buộc nhập đầy đủ.
            </p>
          </div>

          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {formError}
            </div>
          )}

          <form onSubmit={handleCreate} noValidate className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tên sản phẩm <span className="text-rose-600">*</span>
              </label>
              <Input
                placeholder="VD: Bình giữ nhiệt Lock&Lock 500ml"
                value={title}
                hasError={Boolean(fieldErrors.title)}
                onChange={(e) => {
                  const val = e.target.value;
                  setTitle(val);
                  setFieldErrors((prev) => ({ ...prev, title: validateField("title", val) }));
                }}
                onBlur={() => setFieldErrors((prev) => ({ ...prev, title: validateField("title", title) }))}
              />
              <FieldError error={fieldErrors.title} />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Giá bán (VNĐ) <span className="text-rose-600">*</span>
              </label>
              <Input
                type="number"
                min={1}
                step={1000}
                placeholder="VD: 120000"
                value={price}
                hasError={Boolean(fieldErrors.price)}
                onChange={(e) => {
                  const val = e.target.value;
                  setPrice(val);
                  setFieldErrors((prev) => ({ ...prev, price: validateField("price", val) }));
                }}
                onBlur={() => setFieldErrors((prev) => ({ ...prev, price: validateField("price", price) }))}
              />
              <FieldError error={fieldErrors.price} />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Danh mục <span className="text-rose-600">*</span>
              </label>
              <SelectBox
                value={String(catId)}
                onChange={(val) => setCatId(Number(val))}
                icon={<Layers className="h-4 w-4" />}
                placeholder="Chọn danh mục"
                options={categories.map((c) => ({
                  value: String(c.id),
                  label: c.name,
                }))}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tình trạng hiện tại <span className="text-rose-600">*</span>
              </label>
              <SelectBox
                value={condition}
                onChange={setCondition}
                icon={<Sparkles className="h-4 w-4" />}
                searchable={false}
                options={CONDITION_OPTIONS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Địa chỉ giao dịch <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="VD: Ngõ 144 Xuân Thủy, Cầu Giấy, Hà Nội"
                  value={address}
                  hasError={Boolean(fieldErrors.address)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAddress(val);
                    setFieldErrors((prev) => ({ ...prev, address: validateField("address", val) }));
                  }}
                  onBlur={() => setFieldErrors((prev) => ({ ...prev, address: validateField("address", address) }))}
                  className="pl-9"
                />
              </div>
              <FieldError error={fieldErrors.address} />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mô tả chi tiết tình trạng sản phẩm <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                placeholder="Ghi rõ thời gian đã sử dụng, độ mới, phụ kiện đi kèm hoặc vết xước (nếu có)..."
                value={desc}
                onChange={(e) => {
                  const val = e.target.value;
                  setDesc(val);
                  setFieldErrors((prev) => ({ ...prev, desc: validateField("desc", val) }));
                }}
                onBlur={() => setFieldErrors((prev) => ({ ...prev, desc: validateField("desc", desc) }))}
                className={`w-full rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${
                  fieldErrors.desc
                    ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200"
                    : "border-slate-200 focus:border-emerald-500 focus:ring-emerald-200"
                }`}
              />
              <FieldError error={fieldErrors.desc} />
            </div>

            <div className="sm:col-span-2 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  Ảnh sản phẩm thực tế <span className="text-rose-600">*</span> (tối thiểu 1 ảnh)
                </label>
                <span className="text-xs text-slate-500">Đã chọn: {imageUrls.length} ảnh</span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleUploadFiles}
                className="hidden"
              />

              <div className="flex flex-wrap items-start gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingImages}
                >
                  <Camera className="h-4 w-4" />
                  {uploadingImages ? "Đang tải ảnh..." : "Chọn ảnh từ máy / chụp"}
                </Button>

                <div className="flex-1 min-w-[220px]">
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder="Hoặc dán URL ảnh (tùy chọn)"
                      value={urlDraft}
                      hasError={Boolean(fieldErrors.urlDraft)}
                      onChange={(e) => {
                        setUrlDraft(e.target.value);
                        if (fieldErrors.urlDraft) {
                          setFieldErrors((prev) => ({ ...prev, urlDraft: undefined }));
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddImageUrl();
                        }
                      }}
                    />
                    <Button type="button" variant="outline" size="sm" onClick={handleAddImageUrl}>
                      <ImagePlus className="h-4 w-4" /> Thêm link
                    </Button>
                  </div>
                  <FieldError error={fieldErrors.urlDraft} />
                </div>
              </div>

              <FieldError error={fieldErrors.images} />

              {imageUrls.length > 0 && (
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                  {imageUrls.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="relative aspect-square overflow-hidden rounded-xl border border-emerald-200 bg-slate-50"
                    >
                      <img src={url} alt={`Ảnh ${idx + 1}`} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(idx)}
                        title="Xóa ảnh"
                        className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/75 text-white hover:bg-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="sm:col-span-2 flex justify-end gap-2 border-t border-slate-100 pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setFormError("");
                  setFieldErrors({});
                  setShowCreate(false);
                }}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={submitting || uploadingImages}>
                {submitting ? "Đang đăng tin..." : "Đăng bán ngay"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Gõ tên, mô tả hoặc địa chỉ sản phẩm để tìm..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 pr-9"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              title="Xóa từ khóa tìm kiếm"
              className="absolute right-2.5 top-2 flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <SelectBox
          value={categoryId}
          onChange={setCategoryId}
          icon={<Layers className="h-4 w-4" />}
          placeholder="Tất cả danh mục"
          className="w-full sm:w-56"
          options={[
            { value: "", label: "Tất cả danh mục" },
            ...categories.map((c) => ({ value: String(c.id), label: c.name })),
          ]}
        />
      </div>

      {products.length === 0 ? (
        <Card className="py-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700">
            Không tìm thấy sản phẩm phù hợp
            {search.trim() ? ` với từ khóa "${search.trim()}"` : ""}.
          </p>
          {search && (
            <Button type="button" variant="outline" size="sm" onClick={() => setSearch("")}>
              Xóa từ khóa tìm kiếm
            </Button>
          )}
        </Card>
      ) : (
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => {
          const activeIdx = activeImageByProduct[p.id] ?? 0;
          const activeImg = p.images[activeIdx] || p.images[0];
          return (
            <Card key={p.id} className="flex flex-col justify-between p-0 overflow-hidden">
              <div>
                <div className="relative h-48 bg-emerald-50 flex items-center justify-center overflow-hidden">
                  {activeImg ? (
                    <img src={activeImg.image_url} alt={p.title} className="h-full w-full object-cover" />
                  ) : (
                    <Tag className="h-10 w-10 text-emerald-300" />
                  )}
                  {p.images.length > 1 && (
                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-center gap-1.5">
                      {p.images.map((img, idx) => (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() =>
                            setActiveImageByProduct((prev) => ({ ...prev, [p.id]: idx }))
                          }
                          className={`h-2 rounded-full transition ${
                            idx === activeIdx ? "w-5 bg-white shadow" : "w-2 bg-white/60 hover:bg-white"
                          }`}
                          aria-label={`Ảnh ${idx + 1}`}
                        />
                      ))}
                    </div>
                  )}
                </div>
                <div className="p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge tone={p.status === "AVAILABLE" ? "green" : "slate"}>{p.status}</Badge>
                      <Badge tone="blue">{conditionLabel(p.condition)}</Badge>
                    </div>
                    <span className="text-xs text-slate-500">{p.category_name}</span>
                  </div>
                  <h3 className="font-bold text-slate-900 line-clamp-1">{p.title}</h3>
                  <p className="text-lg font-extrabold text-emerald-700">
                    {p.price.toLocaleString("vi-VN")} đ
                  </p>
                  {p.description && (
                    <p className="text-xs text-slate-600 line-clamp-2">{p.description}</p>
                  )}
                  <div className="space-y-0.5 pt-1 text-xs text-slate-500">
                    {p.address && (
                      <p className="flex items-center gap-1 text-slate-600">
                        <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">{p.address}</span>
                      </p>
                    )}
                    <p>Người bán: {p.seller_name}</p>
                  </div>
                </div>
              </div>
              <div className="px-4 pb-4 flex gap-2">
                {user?.id === p.seller_id ? (
                  p.status === "AVAILABLE" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full"
                      onClick={() => handleMarkSold(p.id)}
                    >
                      Đánh dấu đã bán
                    </Button>
                  )
                ) : (
                  <Button size="sm" className="w-full" onClick={() => handleChatSeller(p)}>
                    <MessageCircle className="h-4 w-4" /> Nhắn tin người bán
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
      )}
    </div>
  );
}
