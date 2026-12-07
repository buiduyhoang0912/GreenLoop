import React, { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bell, MessageCircle, Send } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest, getWsUrl } from "@/services/api";
import type { ChatMessage, Conversation, NotificationItem } from "@/types";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

export function ChatPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialConvId = Number(searchParams.get("c") || 0);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<number>(initialConvId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [text, setText] = useState("");
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!user) return;
    apiRequest<Conversation[]>("/conversations").then((list) => {
      setConversations(list);
      if (!selectedId && list.length > 0) setSelectedId(list[0].id);
    }).catch(() => {});
    apiRequest<NotificationItem[]>("/notifications").then(setNotifications).catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user || !selectedId) return;
    apiRequest<ChatMessage[]>(`/conversations/${selectedId}/messages`)
      .then(setMessages)
      .catch(() => {});

    const ws = new WebSocket(getWsUrl(`/ws/conversations/${selectedId}`));
    wsRef.current = ws;
    ws.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.event === "new_message" && parsed.data) {
          setMessages((prev) =>
            prev.some((m) => m.id === parsed.data.id) ? prev : [...prev, parsed.data]
          );
        }
      } catch {
        // ignore malformed frame
      }
    };
    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [user, selectedId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !selectedId) return;
    const content = text.trim();
    setText("");

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ content, message_type: "TEXT" }));
    } else {
      const msg = await apiRequest<ChatMessage>(`/conversations/${selectedId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content }),
      });
      setMessages((prev) => [...prev, msg]);
    }
  };

  if (!user) {
    return (
      <Card className="mx-auto max-w-md text-center py-10 space-y-3">
        <MessageCircle className="mx-auto h-10 w-10 text-emerald-500" />
        <p className="font-semibold">Vui lòng đăng nhập để sử dụng Chat & Thông báo</p>
        <Link to="/login"><Button>Đăng nhập</Button></Link>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-4 space-y-4">
        <h2 className="font-bold text-slate-900 flex items-center gap-2">
          <MessageCircle className="h-5 w-5 text-emerald-600" /> Hội thoại
        </h2>
        <div className="space-y-2">
          {conversations.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa có cuộc trò chuyện nào. Hãy nhắn tin từ Marketplace!</p>
          ) : (
            conversations.map((c) => {
              const other = c.members.find((m) => m.user_id !== user.id);
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-left rounded-xl border p-3 transition ${
                    selectedId === c.id ? "border-emerald-500 bg-emerald-50/60" : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <p className="font-bold text-sm text-slate-900">{other?.full_name || `Hội thoại #${c.id}`}</p>
                  {c.related_product_title && (
                    <p className="text-[11px] text-emerald-700 font-medium truncate">SP: {c.related_product_title}</p>
                  )}
                  <p className="text-xs text-slate-500 truncate mt-0.5">{c.last_message?.content || "Bắt đầu trò chuyện"}</p>
                </button>
              );
            })
          )}
        </div>

        <div className="border-t border-slate-100 pt-3 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Bell className="h-3.5 w-3.5" /> Thông báo ({notifications.length})
          </h3>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {notifications.slice(0, 6).map((n) => (
              <div key={n.id} className="rounded-lg bg-slate-50 p-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">{n.title}</span>
                  <Badge tone={n.is_read ? "slate" : "green"}>{n.type}</Badge>
                </div>
                <p className="text-slate-600 mt-0.5">{n.content}</p>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <Card className="lg:col-span-8 flex flex-col h-[560px]">
        <div className="border-b border-slate-100 pb-3 mb-3 flex items-center justify-between">
          <h2 className="font-bold text-slate-900">
            {selectedId ? `Phòng chat #${selectedId}` : "Chọn một hội thoại"}
          </h2>
          <Badge tone="green">WebSocket Realtime</Badge>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
          {messages.map((m) => {
            const mine = m.sender_id === user.id;
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${
                    mine ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-900"
                  }`}
                >
                  {!mine && <p className="text-[11px] font-bold text-emerald-700 mb-0.5">{m.sender_name}</p>}
                  <p>{m.content}</p>
                </div>
              </div>
            );
          })}
        </div>

        {selectedId > 0 && (
          <form onSubmit={handleSend} className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nhập tin nhắn..." />
            <Button type="submit">
              <Send className="h-4 w-4" />
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
