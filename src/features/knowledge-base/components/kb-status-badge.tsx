import { Badge } from "@/components/ui/badge";
import {
  KB_STATUS_LABEL,
  type KbStatus,
} from "@/features/knowledge-base/knowledge-base";
import { cn } from "@/lib/utils";

const TONE: Record<KbStatus, { badge: string; dot: string }> = {
  published: {
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    dot: "bg-emerald-500",
  },
  draft: {
    badge: "bg-slate-100 text-slate-700 ring-slate-500/20",
    dot: "bg-slate-400",
  },
};

export function KbStatusBadge({ status }: { status: KbStatus }) {
  return (
    <Badge
      className={cn(
        "h-6 gap-1.5 rounded-md border-none px-2 text-xs font-semibold ring-1 ring-inset",
        TONE[status].badge,
      )}
    >
      <span className={cn("size-1.5 rounded-full", TONE[status].dot)} />
      {KB_STATUS_LABEL[status]}
    </Badge>
  );
}
