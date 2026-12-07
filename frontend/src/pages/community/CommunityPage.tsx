import React, { useEffect, useState } from "react";
import { Flag, ImagePlus, MessageSquare, Reply, Send, Trash2, Video } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest } from "@/services/api";
import type { CommentItem, Post, ReactionType } from "@/types";
import { Button, Card, Input } from "@/components/ui/primitives";

const REACTIONS: { type: ReactionType; emoji: string; label: string }[] = [
  { type: "LIKE", emoji: "👍", label: "Thích" },
  { type: "LOVE", emoji: "❤️", label: "Yêu thích" },
  { type: "GREEN", emoji: "🌱", label: "Sống xanh" },
  { type: "CLAP", emoji: "👏", label: "Tuyệt vời" },
  { type: "WOW", emoji: "😮", label: "Ấn tượng" },
];

function emojiFor(type?: string | null): string {
  return REACTIONS.find((r) => r.type === type)?.emoji || "👍";
}

interface PendingMedia {
  file: File;
  previewUrl: string;
  mediaType: "IMAGE" | "VIDEO";
}

export function CommunityPage() {
  const { user } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [content, setContent] = useState("");
  const [pendingMedia, setPendingMedia] = useState<PendingMedia[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [commentsByPost, setCommentsByPost] = useState<Record<number, CommentItem[]>>({});
  const [commentInput, setCommentInput] = useState<Record<number, string>>({});
  const [replyingTo, setReplyingTo] = useState<{ postId: number; commentId: number; authorName: string } | null>(null);
  const [replyText, setReplyText] = useState("");

  const loadPosts = async () => {
    const data = await apiRequest<Post[]>("/posts");
    setPosts(data);
  };

  useEffect(() => {
    loadPosts().catch(() => {});
  }, [user]);

  const handleSelectMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const mapped: PendingMedia[] = files.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
      mediaType: file.type.startsWith("video/") ? "VIDEO" : "IMAGE",
    }));
    setPendingMedia((prev) => [...prev, ...mapped]);
    e.target.value = "";
  };

  const removePendingMedia = (idx: number) => {
    setPendingMedia((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && pendingMedia.length === 0) return;
    setPublishing(true);
    setErrorMsg("");
    try {
      const uploadedItems: { media_url: string; media_type: "IMAGE" | "VIDEO" }[] = [];
      for (const m of pendingMedia) {
        const form = new FormData();
        form.append("file", m.file);
        const res = await apiRequest<{ media_url: string; media_type: "IMAGE" | "VIDEO" }>(
          "/uploads/media",
          { method: "POST", body: form },
          true
        );
        uploadedItems.push(res);
      }

      await apiRequest("/posts", {
        method: "POST",
        body: JSON.stringify({
          content: content.trim() || "Chia sẻ khoảnh khắc sống xanh",
          media_items: uploadedItems,
        }),
      });
      setContent("");
      setPendingMedia([]);
      await loadPosts();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Đăng bài thất bại");
    } finally {
      setPublishing(false);
    }
  };

  const handleReactPost = async (post: Post, reactionType: ReactionType) => {
    if (!user) return;
    const isSame = post.my_reaction === reactionType;
    if (isSame) {
      await apiRequest(`/posts/${post.id}/like`, { method: "DELETE" });
    } else {
      await apiRequest(`/posts/${post.id}/like`, {
        method: "POST",
        body: JSON.stringify({ reaction_type: reactionType }),
      });
    }
    await loadPosts();
  };

  const loadComments = async (postId: number) => {
    const list = await apiRequest<CommentItem[]>(`/posts/${postId}/comments`);
    setCommentsByPost((prev) => ({ ...prev, [postId]: list }));
  };

  const handleAddComment = async (postId: number, parentId?: number) => {
    const text = (parentId ? replyText : commentInput[postId])?.trim();
    if (!text) return;
    await apiRequest(`/posts/${postId}/comments`, {
      method: "POST",
      body: JSON.stringify({ content: text, parent_id: parentId ?? null }),
    });
    if (parentId) {
      setReplyText("");
      setReplyingTo(null);
    } else {
      setCommentInput((prev) => ({ ...prev, [postId]: "" }));
    }
    await loadComments(postId);
    await loadPosts();
  };

  const handleReactComment = async (postId: number, comment: CommentItem, reactionType: ReactionType) => {
    if (!user) return;
    const isSame = comment.my_reaction === reactionType;
    if (isSame) {
      await apiRequest(`/comments/${comment.id}/react`, { method: "DELETE" });
    } else {
      await apiRequest(`/comments/${comment.id}/react`, {
        method: "POST",
        body: JSON.stringify({ reaction_type: reactionType }),
      });
    }
    await loadComments(postId);
  };

  const handleReport = async (postId: number) => {
    if (!user) return;
    const reason = window.prompt("Lý do báo cáo bài viết:");
    if (!reason) return;
    await apiRequest("/reports", {
      method: "POST",
      body: JSON.stringify({ target_type: "POST", target_id: postId, reason }),
    });
    alert("Đã gửi báo cáo tới Admin.");
  };

  const renderCommentNode = (postId: number, c: CommentItem, allComments: CommentItem[], depth: number = 0) => {
    const children = allComments.filter((item) => item.parent_id === c.id);
    const reactionCounts = Object.entries(c.reactions_summary || {});
    return (
      <div key={c.id} className={depth > 0 ? "ml-6 mt-2 border-l-2 border-emerald-200 pl-3" : "mt-2"}>
        <div className="rounded-xl bg-white border border-slate-100 px-3 py-2 text-sm shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-900 text-xs">{c.author_name}</span>
            <span className="text-[11px] text-slate-400">{new Date(c.created_at).toLocaleString("vi-VN")}</span>
          </div>
          <p className="text-slate-800 mt-0.5">{c.content}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
            {user && (
              <div className="inline-flex items-center gap-1">
                {REACTIONS.map((r) => (
                  <button
                    key={r.type}
                    type="button"
                    onClick={() => handleReactComment(postId, c, r.type)}
                    title={r.label}
                    className={`rounded-full px-1.5 py-0.5 transition hover:bg-emerald-50 ${
                      c.my_reaction === r.type ? "bg-emerald-100 ring-1 ring-emerald-400" : ""
                    }`}
                  >
                    {r.emoji}
                  </button>
                ))}
              </div>
            )}
            {reactionCounts.length > 0 && (
              <span className="text-[11px] text-slate-500">
                {reactionCounts.map(([k, v]) => `${emojiFor(k)} ${v}`).join(" · ")}
              </span>
            )}
            {user && (
              <button
                type="button"
                onClick={() => {
                  setReplyingTo({ postId, commentId: c.id, authorName: c.author_name });
                  setReplyText(`@${c.author_name} `);
                }}
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
              >
                <Reply className="h-3 w-3" /> Trả lời
              </button>
            )}
          </div>
        </div>

        {replyingTo?.postId === postId && replyingTo.commentId === c.id && (
          <div className="ml-6 mt-2 flex gap-2">
            <Input
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Trả lời ${replyingTo.authorName}...`}
            />
            <Button size="sm" onClick={() => handleAddComment(postId, c.id)}>
              <Send className="h-3.5 w-3.5" />
            </Button>
            <Button size="sm" variant="outline" onClick={() => setReplyingTo(null)}>
              Hủy
            </Button>
          </div>
        )}

        {children.map((child) => renderCommentNode(postId, child, allComments, depth + 1))}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Cộng Đồng Sống Xanh</h1>
        <p className="text-sm text-slate-600">
          Chia sẻ ảnh, video hành trình tái chế, thả cảm xúc và thảo luận cùng mọi người.
        </p>
      </div>

      {errorMsg && <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-sm text-rose-700">{errorMsg}</div>}

      {user && (
        <Card>
          <form onSubmit={handleCreatePost} className="space-y-3">
            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Hôm nay bạn đã tái chế những gì? Hãy chia sẻ ảnh hoặc video..."
              className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-emerald-500 focus:outline-none"
            />

            {pendingMedia.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {pendingMedia.map((m, idx) => (
                  <div key={idx} className="relative rounded-xl overflow-hidden border border-slate-200 bg-black/5">
                    {m.mediaType === "VIDEO" ? (
                      <video src={m.previewUrl} controls className="h-36 w-full object-cover" />
                    ) : (
                      <img src={m.previewUrl} alt="preview" className="h-36 w-full object-cover" />
                    )}
                    <button
                      type="button"
                      onClick={() => removePendingMedia(idx)}
                      className="absolute top-1.5 right-1.5 rounded-full bg-black/60 p-1 text-white hover:bg-black"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-emerald-50 transition">
                  <ImagePlus className="h-4 w-4 text-emerald-600" />
                  <span>Thêm Ảnh</span>
                  <input type="file" accept=".jpg,.jpeg,.png,.webp,image/*" multiple className="hidden" onChange={handleSelectMedia} />
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-emerald-50 transition">
                  <Video className="h-4 w-4 text-emerald-600" />
                  <span>Thêm Video</span>
                  <input type="file" accept=".mp4,.webm,.mov,video/*" multiple className="hidden" onChange={handleSelectMedia} />
                </label>
              </div>
              <Button type="submit" size="sm" disabled={publishing}>
                {publishing ? "Đang đăng..." : "Đăng bài"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="space-y-4">
        {posts.map((post) => {
          const mediaList =
            post.media && post.media.length > 0
              ? post.media
              : post.images.map((url) => ({ url, media_type: "IMAGE" as const }));
          const summaryEntries = Object.entries(post.reactions_summary || {});
          const allComments = commentsByPost[post.id];
          const topLevelComments = allComments ? allComments.filter((c) => !c.parent_id) : [];

          return (
            <Card key={post.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900">{post.author_name}</p>
                  <p className="text-xs text-slate-400">{new Date(post.created_at).toLocaleString("vi-VN")}</p>
                </div>
                {user && (
                  <button
                    onClick={() => handleReport(post.id)}
                    className="text-slate-400 hover:text-rose-600 p-1"
                    title="Báo cáo"
                  >
                    <Flag className="h-4 w-4" />
                  </button>
                )}
              </div>

              <p className="text-sm text-slate-800 whitespace-pre-line">{post.content}</p>

              {mediaList.length > 0 && (
                <div className={`grid gap-2 ${mediaList.length > 1 ? "sm:grid-cols-2" : "grid-cols-1"}`}>
                  {mediaList.map((m, idx) =>
                    m.media_type === "VIDEO" ? (
                      <video
                        key={idx}
                        src={m.url}
                        controls
                        className="w-full max-h-96 rounded-xl border border-slate-200 bg-black"
                      />
                    ) : (
                      <img
                        key={idx}
                        src={m.url}
                        alt={`Ảnh bài viết #${post.id}`}
                        className="w-full max-h-96 rounded-xl object-cover border border-slate-200"
                      />
                    )
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-1.5">
                  {REACTIONS.map((r) => {
                    const active = post.my_reaction === r.type;
                    return (
                      <button
                        key={r.type}
                        type="button"
                        disabled={!user}
                        onClick={() => handleReactPost(post, r.type)}
                        title={r.label}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium border transition ${
                          active
                            ? "border-emerald-500 bg-emerald-50 text-emerald-900 font-bold"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        } disabled:opacity-60`}
                      >
                        <span>{r.emoji}</span>
                        {post.reactions_summary?.[r.type] ? <span>{post.reactions_summary[r.type]}</span> : null}
                      </button>
                    );
                  })}
                  {summaryEntries.length > 0 && (
                    <span className="text-xs text-slate-500 ml-1">({post.likes_count} cảm xúc)</span>
                  )}
                </div>

                <button
                  onClick={() => loadComments(post.id)}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-700"
                >
                  <MessageSquare className="h-4 w-4" />
                  {post.comments_count} Bình luận
                </button>
              </div>

              {allComments && (
                <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                  {topLevelComments.length === 0 ? (
                    <p className="text-xs text-slate-500">Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ!</p>
                  ) : (
                    topLevelComments.map((c) => renderCommentNode(post.id, c, allComments, 0))
                  )}

                  {user && (
                    <div className="flex gap-2 pt-2">
                      <Input
                        placeholder="Viết bình luận..."
                        value={commentInput[post.id] || ""}
                        onChange={(e) => setCommentInput({ ...commentInput, [post.id]: e.target.value })}
                      />
                      <Button size="sm" onClick={() => handleAddComment(post.id)}>
                        <Send className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
