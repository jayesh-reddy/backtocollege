import { useEffect, useState, type FormEvent } from 'react';
import { Heart, Laugh, MessageSquarePlus, Send, Sparkles } from 'lucide-react';
import { fetchMemoryFeedback, postMemoryFeedback, reactToMemory } from '../../api/client';
import type { FeedbackComment, Reactions, ReactionType } from '../../types/memory';

interface FeedbackPanelProps {
  memoryId: string;
  initialReactions: Reactions;
  onReactionsUpdated?: (memoryId: string, reactions: Reactions) => void;
  onCommentAdded?: (memoryId: string) => void;
}

const REACTION_META: { type: ReactionType; label: string; icon: typeof Heart; activeClass: string }[] = [
  { type: 'heart', label: 'Love', icon: Heart, activeClass: 'text-rose-400 border-rose-400/40 bg-rose-500/15' },
  { type: 'laugh', label: 'Laugh', icon: Laugh, activeClass: 'text-amber-300 border-amber-400/40 bg-amber-500/15' },
  { type: 'nostalgic', label: 'Nostalgic', icon: Sparkles, activeClass: 'text-indigo-300 border-indigo-400/40 bg-indigo-500/15' },
];

export function FeedbackPanel({
  memoryId,
  initialReactions,
  onReactionsUpdated,
  onCommentAdded,
}: FeedbackPanelProps) {
  const [reactions, setReactions] = useState<Reactions>(initialReactions);
  const [comments, setComments] = useState<FeedbackComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [authorName, setAuthorName] = useState('');
  const [commentText, setCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setReactions(initialReactions);

    fetchMemoryFeedback(memoryId)
      .then((res) => {
        if (!active) return;
        setReactions(res.reactions);
        setComments(res.comments);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load feedback');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [memoryId, initialReactions]);

  const handleReact = async (type: ReactionType) => {
    try {
      const res = await reactToMemory(memoryId, type);
      setReactions(res.reactions);
      onReactionsUpdated?.(memoryId, res.reactions);
    } catch {
      // Ignore transient error
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await postMemoryFeedback(memoryId, {
        authorName: authorName.trim(),
        comment: commentText.trim(),
      });
      setComments((prev) => [res.feedback, ...prev]);
      setCommentText('');
      onCommentAdded?.(memoryId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post comment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Reactions Bar */}
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Reactions
        </p>
        <div className="grid grid-cols-3 gap-2">
          {REACTION_META.map(({ type, label, icon: Icon, activeClass }) => (
            <button
              key={type}
              type="button"
              onClick={() => handleReact(type)}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition hover:scale-[1.03] active:scale-[0.98] ${activeClass}`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
              <span className="ml-0.5 font-mono text-[11px] opacity-90">{reactions[type] || 0}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Add Feedback / Memory Note Form */}
      <form onSubmit={handleSubmit} className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
        <div className="flex items-center gap-1.5 text-xs font-medium text-amber-200">
          <MessageSquarePlus className="h-3.5 w-3.5" />
          <span>Leave a Memory Note / Feedback</span>
        </div>
        <input
          type="text"
          value={authorName}
          onChange={(e) => setAuthorName(e.target.value)}
          placeholder="Your name (optional, e.g. Karthik 21CS)"
          className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/50 focus:outline-none"
        />
        <div className="flex gap-2">
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Write a nostalgic comment..."
            className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/50 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!commentText.trim() || submitting}
            className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-[#090b14] transition hover:bg-amber-300 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
        {error && <p className="text-[11px] text-rose-300">{error}</p>}
      </form>

      {/* Comments List */}
      <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
        {loading ? (
          <p className="py-4 text-center text-xs text-slate-400">Loading memories & notes...</p>
        ) : comments.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-white/10 py-6 text-center text-xs text-slate-400">
            No feedback yet — be the first to drop a memory note!
          </p>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-200">{c.authorName}</span>
                <span className="text-[10px] text-slate-500">
                  {new Date(c.createdAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-200">{c.comment}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
