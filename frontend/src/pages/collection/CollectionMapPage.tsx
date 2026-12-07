import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import L from "leaflet";
import { Camera, Check, Clock, ExternalLink, Globe, Layers, LocateFixed, MapPin, MessageCircle, Navigation, PackagePlus, Phone, Search, Store, Truck, Upload, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest } from "@/services/api";
import type { CollectionPoint, CollectionRequest, WasteMaterial } from "@/types";
import { Badge, Button, Card, Input, SelectBox } from "@/components/ui/primitives";

export function CollectionMapPage() {
  const { user, hasRole } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialMaterial = searchParams.get("material") || "";

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const [points, setPoints] = useState<CollectionPoint[]>([]);
  const [materials, setMaterials] = useState<WasteMaterial[]>([]);
  const [selectedMaterial, setSelectedMaterial] = useState(initialMaterial);
  const [selectedPoint, setSelectedPoint] = useState<CollectionPoint | null>(null);

  const [myRequests, setMyRequests] = useState<CollectionRequest[]>([]);
  const [collectorRequests, setCollectorRequests] = useState<CollectionRequest[]>([]);
  const [activeTab, setActiveTab] = useState<"map" | "my-requests" | "collector">("map");
  const [mapMode, setMapMode] = useState<"google" | "osm">("google");
  const [googleFocus, setGoogleFocus] = useState<"station" | "user">("station");
  const [locating, setLocating] = useState(false);
  const [addressQuery, setAddressQuery] = useState("");
  const [searchingAddress, setSearchingAddress] = useState(false);
  const [userLocation, setUserLocation] = useState<{
    display_name: string;
    latitude: number;
    longitude: number;
  } | null>(null);

  // Create request form
  const [deliveryMethod, setDeliveryMethod] = useState<"DROP_OFF" | "PICKUP">("DROP_OFF");
  const [reqMaterialId, setReqMaterialId] = useState<number>(0);
  const [estWeight, setEstWeight] = useState<string>("2.0");
  const [pickupAddress, setPickupAddress] = useState("");
  const [note, setNote] = useState("");
  const [reqImageFile, setReqImageFile] = useState<File | null>(null);
  const [reqImagePreview, setReqImagePreview] = useState<string>("");
  const [submittingReq, setSubmittingReq] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Collector confirm weight inline state
  const [weightInputs, setWeightInputs] = useState<Record<number, string>>({});

  const loadPoints = async (matCode: string) => {
    const query = matCode ? `?material=${encodeURIComponent(matCode)}` : "";
    const list = await apiRequest<CollectionPoint[]>(`/collection-points${query}`);
    setPoints(list);
    if (list.length > 0 && !selectedPoint) {
      setSelectedPoint(list[0]);
      if (list[0].materials.length > 0) setReqMaterialId(list[0].materials[0].material_id);
    }
  };

  const loadUserRequests = async () => {
    if (!user) return;
    const reqs = await apiRequest<CollectionRequest[]>("/collection-requests");
    setMyRequests(reqs);
    if (hasRole("COLLECTOR") && user.collector_profile?.verification_status === "VERIFIED") {
      const creqs = await apiRequest<CollectionRequest[]>("/collector/requests").catch(() => []);
      setCollectorRequests(creqs);
    }
  };

  useEffect(() => {
    apiRequest<WasteMaterial[]>("/waste/materials").then(setMaterials).catch(() => {});
  }, []);

  useEffect(() => {
    loadPoints(selectedMaterial).catch(() => {});
  }, [selectedMaterial]);

  useEffect(() => {
    loadUserRequests().catch(() => {});
  }, [user]);

  const findNearbyMe = () => {
    if (!navigator.geolocation) {
      setErrorMsg("Trình duyệt không hỗ trợ định vị GPS.");
      return;
    }
    setLocating(true);
    setErrorMsg("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const params = new URLSearchParams({
            lat: String(latitude),
            lng: String(longitude),
            radius: "100000",
          });
          if (selectedMaterial) params.set("material", selectedMaterial);
          const list = await apiRequest<CollectionPoint[]>(`/collection-points/nearby?${params.toString()}`);
          setUserLocation({ display_name: "Vị trí GPS của bạn", latitude, longitude });
          if (list.length > 0) {
            setPoints(list);
            setSelectedPoint(list[0]);
            if (list[0].materials.length > 0) setReqMaterialId(list[0].materials[0].material_id);
            setStatusMsg(`Đã tìm thấy ${list.length} điểm thu gom gần vị trí của bạn.`);
          } else {
            setStatusMsg("Không có điểm thu gom trong bán kính 100 km, đang hiển thị tất cả điểm.");
          }
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : "Không tìm được điểm gần bạn");
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setErrorMsg("Không lấy được vị trí GPS. Hãy cấp quyền Vị trí cho trình duyệt.");
      }
    );
  };

  const findByAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addressQuery.trim()) return;
    setSearchingAddress(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const params = new URLSearchParams({ address: addressQuery.trim(), radius: "50000" });
      if (selectedMaterial) params.set("material", selectedMaterial);
      const res = await apiRequest<{
        resolved_location: { display_name: string; latitude: number; longitude: number };
        within_radius: boolean;
        points: CollectionPoint[];
      }>(`/collection-points/nearby-by-address?${params.toString()}`);

      setUserLocation(res.resolved_location);
      if (!pickupAddress) setPickupAddress(addressQuery.trim());
      setPoints(res.points);
      if (res.points.length > 0) {
        setSelectedPoint(res.points[0]);
        if (res.points[0].materials.length > 0) setReqMaterialId(res.points[0].materials[0].material_id);
        const nearest = res.points[0];
        setStatusMsg(
          res.within_radius
            ? `Đã xác định "${res.resolved_location.display_name}". Điểm gần nhất: ${nearest.name} (~${nearest.distance_km?.toFixed(1)} km).`
            : `Không có điểm trong 50 km quanh "${res.resolved_location.display_name}". Đang sắp xếp theo khoảng cách gần nhất (~${nearest.distance_km?.toFixed(1)} km).`
        );
      } else {
        setStatusMsg("Không có điểm thu gom phù hợp với vật liệu đã chọn.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không tìm được địa chỉ");
    } finally {
      setSearchingAddress(false);
    }
  };

  useEffect(() => {
    if (activeTab !== "map" || mapMode !== "osm" || !mapContainerRef.current) {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markersLayerRef.current = null;
      }
      return;
    }
    if (!mapRef.current) {
      const map = L.map(mapContainerRef.current).setView([21.0285, 105.8542], 12);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map);
      markersLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
    }

    const layer = markersLayerRef.current;
    if (layer && mapRef.current) {
      layer.clearLayers();
      if (userLocation) {
        const userIcon = L.divIcon({
          className: "greenloop-user-pin",
          html: `<div style="background:#2563eb;color:#fff;width:28px;height:28px;border-radius:9999px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);font-weight:700;font-size:12px;">Tôi</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });
        L.marker([userLocation.latitude, userLocation.longitude], { icon: userIcon })
          .bindPopup(`<b>Vị trí của bạn</b><br/>${userLocation.display_name}`)
          .addTo(layer);
      }
      points.forEach((pt) => {
        const icon = L.divIcon({
          className: "greenloop-pin",
          html: `<div style="background:#059669;color:#fff;width:28px;height:28px;border-radius:9999px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);font-weight:700;font-size:12px;">♻</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });
        const marker = L.marker([pt.latitude, pt.longitude], { icon });
        marker.bindPopup(`<b>${pt.name}</b><br/>${pt.address}`);
        marker.on("click", () => {
          setSelectedPoint(pt);
          if (pt.materials.length > 0) setReqMaterialId(pt.materials[0].material_id);
        });
        marker.addTo(layer);
      });
      if (selectedPoint) {
        mapRef.current.setView([selectedPoint.latitude, selectedPoint.longitude], 13);
      } else if (points.length > 0) {
        mapRef.current.setView([points[0].latitude, points[0].longitude], 12);
      }
    }
  }, [points, activeTab, mapMode, selectedPoint, userLocation]);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedPoint) {
      setErrorMsg("Vui lòng đăng nhập và chọn một điểm thu gom.");
      return;
    }
    if (!reqImageFile) {
      setErrorMsg("Vui lòng tải hoặc chụp ảnh minh họa rác cần giao.");
      return;
    }
    setErrorMsg("");
    setStatusMsg("");
    setSubmittingReq(true);
    try {
      const form = new FormData();
      form.append("image", reqImageFile);
      const uploaded = await apiRequest<{ image_url: string }>("/uploads/image", { method: "POST", body: form }, true);

      await apiRequest("/collection-requests", {
        method: "POST",
        body: JSON.stringify({
          collection_point_id: selectedPoint.id,
          delivery_method: deliveryMethod,
          pickup_address: deliveryMethod === "PICKUP" ? pickupAddress : undefined,
          image_url: uploaded.image_url,
          estimated_note: note || undefined,
          items: [{ material_id: reqMaterialId, estimated_weight: parseFloat(estWeight) || 1.0 }],
        }),
      });
      setStatusMsg("Đã gửi yêu cầu thu gom kèm ảnh minh họa thành công!");
      setNote("");
      setReqImageFile(null);
      setReqImagePreview("");
      await loadUserRequests();
      setActiveTab("my-requests");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Tạo yêu cầu thất bại");
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleCollectorAction = async (reqId: number, action: "accept" | "reject" | "complete") => {
    try {
      await apiRequest(`/collector/requests/${reqId}/${action}`, {
        method: action === "complete" ? "POST" : "PATCH",
      });
      await loadUserRequests();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Thao tác thất bại");
    }
  };

  const handleConfirmWeight = async (req: CollectionRequest) => {
    try {
      const weight = parseFloat(weightInputs[req.id] || String(req.items[0]?.estimated_weight || 1));
      await apiRequest(`/collector/requests/${req.id}/confirm-weight`, {
        method: "POST",
        body: JSON.stringify({
          items: [{ material_id: req.items[0].material_id, actual_weight: weight }],
        }),
      });
      await loadUserRequests();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không xác nhận được khối lượng");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bản Đồ Điểm Thu Gom & Giao Rác</h1>
          <p className="text-sm text-slate-600">
            Xem trực quan điểm thu gom trên Google Maps, định vị gần bạn, chỉ đường và đặt lịch thu gom nhận Xu Xanh.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant={activeTab === "map" ? "primary" : "outline"} size="sm" onClick={() => setActiveTab("map")}>
            <MapPin className="h-4 w-4" /> Bản đồ & Đặt lịch
          </Button>
          {user && (
            <Button
              variant={activeTab === "my-requests" ? "primary" : "outline"}
              size="sm"
              onClick={() => setActiveTab("my-requests")}
            >
              <PackagePlus className="h-4 w-4" /> Yêu cầu của tôi ({myRequests.length})
            </Button>
          )}
          {hasRole("COLLECTOR") && (
            <Button
              variant={activeTab === "collector" ? "primary" : "outline"}
              size="sm"
              onClick={() => setActiveTab("collector")}
            >
              <Truck className="h-4 w-4" /> Collector ({collectorRequests.length})
            </Button>
          )}
        </div>
      </div>

      {errorMsg && <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-sm text-rose-700">{errorMsg}</div>}
      {statusMsg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-700">{statusMsg}</div>}

      {activeTab === "map" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            <Card className="p-3 space-y-3">
              <form onSubmit={findByAddress} className="flex flex-col sm:flex-row gap-2">
                <Input
                  value={addressQuery}
                  onChange={(e) => setAddressQuery(e.target.value)}
                  placeholder="Nhập địa chỉ của bạn (VD: 144 Xuân Thủy, Cầu Giấy, Hà Nội hoặc Quận 1, TP.HCM)"
                />
                <div className="flex gap-2 shrink-0">
                  <Button type="submit" size="sm" disabled={searchingAddress || !addressQuery.trim()}>
                    <Search className="h-4 w-4" />
                    {searchingAddress ? "Đang tìm..." : "Tìm theo địa chỉ"}
                  </Button>
                  <Button type="button" size="sm" variant="secondary" onClick={findNearbyMe} disabled={locating}>
                    <LocateFixed className="h-4 w-4" />
                    {locating ? "Định vị..." : "GPS"}
                  </Button>
                </div>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <SelectBox
                    size="sm"
                    value={selectedMaterial}
                    onChange={setSelectedMaterial}
                    icon={<Layers className="h-3.5 w-3.5" />}
                    placeholder="Tất cả vật liệu"
                    className="w-60"
                    options={[
                      { value: "", label: "Tất cả vật liệu" },
                      ...materials.map((m) => ({
                        value: m.material_code,
                        label: m.material_name,
                        hint: m.material_code,
                      })),
                    ]}
                  />
                  <Badge tone="green">{points.length} trạm xác minh</Badge>
                </div>

                <div className="flex rounded-xl border border-slate-200 p-0.5 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setMapMode("google")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      mapMode === "google" ? "bg-emerald-600 text-white" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Google Maps
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapMode("osm")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      mapMode === "osm" ? "bg-emerald-600 text-white" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Bản đồ đa điểm
                  </button>
                </div>
              </div>

              {mapMode === "google" ? (
                selectedPoint || userLocation ? (
                  <div className="space-y-2">
                    {userLocation && selectedPoint && (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setGoogleFocus("station")}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition ${
                            googleFocus === "station"
                              ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                              : "border-slate-200 text-slate-600"
                          }`}
                        >
                          Xem trạm thu gom ({selectedPoint.name})
                        </button>
                        <button
                          type="button"
                          onClick={() => setGoogleFocus("user")}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition ${
                            googleFocus === "user"
                              ? "border-sky-600 bg-sky-50 text-sky-800"
                              : "border-slate-200 text-slate-600"
                          }`}
                        >
                          Xem vị trí bạn tìm trên Google Maps
                        </button>
                      </div>
                    )}
                    <iframe
                      title="Google Maps GreenLoop"
                      src={
                        googleFocus === "user" && userLocation
                          ? `https://maps.google.com/maps?q=${encodeURIComponent(
                              addressQuery.trim() || `${userLocation.latitude},${userLocation.longitude}`
                            )}&hl=vi&z=16&output=embed`
                          : `https://maps.google.com/maps?q=${selectedPoint?.latitude},${selectedPoint?.longitude}&hl=vi&z=15&output=embed`
                      }
                      className="h-[380px] w-full rounded-xl border border-slate-200"
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                    {selectedPoint && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50/70 px-3 py-2 text-xs">
                        <span className="font-semibold text-emerald-950 truncate">
                          {googleFocus === "user" && userLocation
                            ? `Vị trí của bạn: ${userLocation.display_name}`
                            : `Đang xem: ${selectedPoint.name} (${selectedPoint.address})`}
                        </span>
                        <a
                          href={
                            userLocation
                              ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
                                  addressQuery.trim() || `${userLocation.latitude},${userLocation.longitude}`
                                )}&destination=${selectedPoint.latitude},${selectedPoint.longitude}`
                              : `https://www.google.com/maps/dir/?api=1&destination=${selectedPoint.latitude},${selectedPoint.longitude}`
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline shrink-0"
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          {userLocation ? "Chỉ đường từ địa chỉ của bạn" : "Chỉ đường Google Maps"}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="h-[380px] flex items-center justify-center rounded-xl border border-slate-200 text-sm text-slate-500">
                    Chọn một điểm thu gom bên dưới để xem trên Google Maps.
                  </div>
                )
              ) : (
                <div ref={mapContainerRef} className="h-[380px] w-full rounded-xl overflow-hidden border border-slate-200" />
              )}
            </Card>

            <div className="grid gap-3 sm:grid-cols-2">
              {points.map((pt) => (
                <button
                  key={pt.id}
                  onClick={() => {
                    setSelectedPoint(pt);
                    if (pt.materials.length > 0) setReqMaterialId(pt.materials[0].material_id);
                  }}
                  className={`text-left rounded-2xl border p-4 transition ${
                    selectedPoint?.id === pt.id
                      ? "border-emerald-500 bg-emerald-50/50 shadow-sm"
                      : "border-slate-200 bg-white hover:border-emerald-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-slate-900 text-sm">{pt.name}</h3>
                    <div className="flex items-center gap-1 shrink-0">
                      {pt.distance_km != null && <Badge tone="blue">{pt.distance_km.toFixed(1)} km</Badge>}
                      <Badge tone="green">Verified</Badge>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{pt.address}</p>
                  {pt.contact_name && (
                    <p className="text-xs text-slate-700 font-medium mt-1.5 flex items-center gap-1">
                      <Store className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span className="truncate">{pt.contact_name}</span>
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-slate-600">
                    {pt.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3 text-emerald-600" /> {pt.phone}
                      </span>
                    )}
                    {pt.facebook_url && (
                      <span className="inline-flex items-center gap-1 text-sky-700 font-medium">
                        <Globe className="h-3 w-3" /> Facebook
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {pt.materials.map((m) => (
                      <span key={m.id} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {m.material_code} ({m.reward_rate} xu/kg)
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <Card className="lg:col-span-5 space-y-4 h-fit">
            <h2 className="text-lg font-bold text-slate-900">Tạo yêu cầu giao rác</h2>
            {selectedPoint ? (
              <form onSubmit={handleCreateRequest} className="space-y-3.5">
                <div className="rounded-xl bg-emerald-50 p-3.5 text-sm space-y-2 border border-emerald-100">
                  <div>
                    <p className="font-bold text-emerald-950">{selectedPoint.name}</p>
                    <p className="text-xs text-emerald-700">{selectedPoint.address}</p>
                  </div>
                  {selectedPoint.description && (
                    <p className="text-xs text-slate-700 leading-relaxed">{selectedPoint.description}</p>
                  )}
                  <div className="space-y-1 text-xs text-slate-700 pt-1 border-t border-emerald-200/60">
                    {selectedPoint.contact_name && (
                      <p className="flex items-center gap-1.5">
                        <Store className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                        <span><b>Chủ shop / Phụ trách:</b> {selectedPoint.contact_name}</span>
                      </p>
                    )}
                    {selectedPoint.phone && (
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                        <span>
                          <b>SĐT:</b>{" "}
                          <a href={`tel:${selectedPoint.phone}`} className="font-semibold text-emerald-800 hover:underline">
                            {selectedPoint.phone}
                          </a>
                        </span>
                      </p>
                    )}
                    {selectedPoint.opening_hours && (
                      <p className="flex items-start gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-emerald-700 shrink-0 mt-0.5" />
                        <span>
                          <b>Giờ mở cửa:</b>{" "}
                          {Object.entries(selectedPoint.opening_hours)
                            .map(([k, v]) => `${k}: ${v}`)
                            .join(" • ")}
                        </span>
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {selectedPoint.facebook_url && (
                        <a
                          href={selectedPoint.facebook_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-200 transition"
                        >
                          <Globe className="h-3.5 w-3.5" /> Facebook Shop <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {user && user.id !== selectedPoint.collector_user_id && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const conv = await apiRequest<{ id: number }>("/conversations", {
                                method: "POST",
                                body: JSON.stringify({
                                  recipient_id: selectedPoint.collector_user_id,
                                  type: "DIRECT",
                                }),
                              });
                              navigate(`/chat?c=${conv.id}`);
                            } catch (err) {
                              setErrorMsg(err instanceof Error ? err.message : "Không mở được hội thoại");
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 transition"
                        >
                          <MessageCircle className="h-3.5 w-3.5" /> Nhắn tin với trạm
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryMethod("DROP_OFF")}
                    className={`rounded-xl border p-2 text-xs font-semibold ${
                      deliveryMethod === "DROP_OFF" ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200"
                    }`}
                  >
                    Tự mang đến trạm
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryMethod("PICKUP")}
                    className={`rounded-xl border p-2 text-xs font-semibold ${
                      deliveryMethod === "PICKUP" ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200"
                    }`}
                  >
                    Thu gom tại nhà
                  </button>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Loại vật liệu</label>
                  <SelectBox
                    value={String(reqMaterialId)}
                    onChange={(val) => setReqMaterialId(Number(val))}
                    icon={<PackagePlus className="h-4 w-4" />}
                    placeholder="Chọn loại vật liệu"
                    options={selectedPoint.materials.map((m) => ({
                      value: String(m.material_id),
                      label: m.material_name,
                      hint: `${m.reward_rate} Xu/kg`,
                    }))}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Khối lượng ước tính (kg)</label>
                  <Input type="number" step="0.1" min="0.1" value={estWeight} onChange={(e) => setEstWeight(e.target.value)} required />
                </div>

                {deliveryMethod === "PICKUP" && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">Địa chỉ thu gom</label>
                    <Input value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} required placeholder="Số nhà, đường, quận..." />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Camera className="h-3.5 w-3.5 text-emerald-600" />
                    Ảnh minh họa rác cần giao <span className="text-rose-600">*</span>
                  </label>
                  {reqImagePreview ? (
                    <div className="relative rounded-xl border border-emerald-200 bg-emerald-50/30 p-2">
                      <img src={reqImagePreview} alt="Ảnh minh họa" className="max-h-44 w-full rounded-lg object-contain" />
                      <button
                        type="button"
                        onClick={() => {
                          setReqImageFile(null);
                          setReqImagePreview("");
                        }}
                        className="mt-2 w-full rounded-lg border border-slate-200 bg-white py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Chọn ảnh khác
                      </button>
                    </div>
                  ) : (
                    <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/30 px-3 py-4 text-center hover:bg-emerald-50 transition">
                      <Upload className="h-6 w-6 text-emerald-600 mb-1" />
                      <span className="text-xs font-semibold text-slate-700">Chụp hoặc tải ảnh lô rác (.jpg, .png, .webp)</span>
                      <span className="text-[11px] text-slate-500 mt-0.5">Giúp đơn vị thu gom kiểm tra tình trạng rác trước khi nhận</span>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setReqImageFile(f);
                          setReqImagePreview(URL.createObjectURL(f));
                        }}
                      />
                    </label>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Ghi chú</label>
                  <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: Đã rửa sạch, bóp dẹp" />
                </div>

                <Button type="submit" className="w-full" disabled={!user || submittingReq}>
                  {submittingReq ? "Đang tải ảnh & gửi yêu cầu..." : user ? "Gửi yêu cầu giao rác" : "Đăng nhập để gửi yêu cầu"}
                </Button>
              </form>
            ) : (
              <p className="text-sm text-slate-500">Chọn một điểm thu gom trên bản đồ.</p>
            )}
          </Card>
        </div>
      )}

      {activeTab === "my-requests" && (
        <div className="grid gap-4 md:grid-cols-2">
          {myRequests.length === 0 ? (
            <Card className="md:col-span-2 text-center text-slate-500 py-10">Chưa có yêu cầu thu gom nào.</Card>
          ) : (
            myRequests.map((req) => (
              <Card key={req.id} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">Yêu cầu #{req.id} • {req.collection_point_name}</span>
                  <Badge tone={req.status === "COMPLETED" ? "green" : req.status === "REJECTED" || req.status === "CANCELLED" ? "red" : "amber"}>
                    {req.status}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500">
                  Hình thức: {req.delivery_method} {req.pickup_address ? `• ${req.pickup_address}` : ""}
                </p>
                {req.image_url && (
                  <img
                    src={req.image_url}
                    alt={`Ảnh yêu cầu #${req.id}`}
                    className="h-40 w-full rounded-xl object-cover border border-slate-200"
                  />
                )}
                <div className="text-sm text-slate-700">
                  {req.items.map((it) => (
                    <div key={it.id}>
                      {it.material_name}: ước tính {it.estimated_weight} kg
                    </div>
                  ))}
                </div>
                {req.transaction && (
                  <div className="rounded-xl bg-emerald-50 p-2.5 text-xs text-emerald-900">
                    Khối lượng thực tế: <b>{req.transaction.actual_weight} kg</b> • Thưởng: <b>+{req.transaction.total_coins} Xu Xanh</b>
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {activeTab === "collector" && (
        <div className="space-y-4">
          {collectorRequests.length === 0 ? (
            <Card className="text-center text-slate-500 py-10">Chưa có yêu cầu gửi tới trạm của bạn.</Card>
          ) : (
            collectorRequests.map((req) => (
              <Card key={req.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">#{req.id} – {req.user_name}</span>
                    <Badge tone={req.status === "COMPLETED" ? "green" : "amber"}>{req.status}</Badge>
                  </div>
                  <p className="text-xs text-slate-500">{req.collection_point_name} • {req.delivery_method}</p>
                  <p className="text-sm text-slate-700">
                    {req.items.map((i) => `${i.material_name} (${i.estimated_weight} kg)`).join(", ")}
                  </p>
                  {req.image_url && (
                    <img
                      src={req.image_url}
                      alt={`Ảnh rác yêu cầu #${req.id}`}
                      className="h-28 w-44 rounded-xl object-cover border border-slate-200"
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {req.status === "PENDING" && (
                    <>
                      <Button size="sm" onClick={() => handleCollectorAction(req.id, "accept")}>
                        <Check className="h-4 w-4" /> Tiếp nhận
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => handleCollectorAction(req.id, "reject")}>
                        <X className="h-4 w-4" /> Từ chối
                      </Button>
                    </>
                  )}
                  {(req.status === "ACCEPTED" || req.status === "SCHEDULED" || req.status === "RECEIVED") && (
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        step="0.1"
                        className="w-24"
                        placeholder="kg"
                        value={weightInputs[req.id] ?? String(req.items[0]?.estimated_weight || 1)}
                        onChange={(e) => setWeightInputs({ ...weightInputs, [req.id]: e.target.value })}
                      />
                      <Button size="sm" variant="secondary" onClick={() => handleConfirmWeight(req)}>
                        Xác nhận cân
                      </Button>
                    </div>
                  )}
                  {req.status === "WEIGHT_CONFIRMED" && (
                    <Button size="sm" onClick={() => handleCollectorAction(req.id, "complete")}>
                      Hoàn tất & Cộng Xu
                    </Button>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
