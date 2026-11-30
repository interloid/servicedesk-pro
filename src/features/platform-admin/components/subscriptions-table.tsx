"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import { CalendarClock, Download, Eye, Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  TEAM_DIALOG_CONTENT,
  TEAM_DIALOG_TITLE,
} from "@/features/team/components/modal-buttons";
import { getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  listTenantInvoicesAction,
  refundTenantInvoiceAction,
} from "../actions/platform-invoices.actions";
import { formatCurrency, formatDate } from "../format";
import {
  UNLIMITED_SEATS,
  type PlatformSubscription,
  type PlatformTenantInvoice,
  type SubscriptionStage,
} from "../types";
import {
  DataTable,
  FilterTabs,
  PLATFORM_ICON_BUTTON,
  PLATFORM_CARD,
  SearchField,
  TablePaginationFooter,
} from "./platform-ui";
import { ToneBadge, type BadgeTone } from "./status-badge";
import { useTablePagination } from "./use-table-pagination";

type Filter =
  "all" | "active" | "trialing" | "past_due" | "cancelling" | "ended";

const FILTERS: Array<{ label: string; value: Filter }> = [
  { label: "All", value: "all" },
  { label: "Active", value: "active" },
  { label: "In trial", value: "trialing" },
  { label: "Past due", value: "past_due" },
  { label: "Cancelling", value: "cancelling" },
  { label: "Cancelled", value: "ended" },
];

const STAGES: Record<SubscriptionStage, { label: string; tone: BadgeTone }> = {
  active: { label: "Active", tone: "green" },
  trialing: { label: "In trial", tone: "blue" },
  past_due: { label: "Past due", tone: "amber" },
  cancelling: { label: "Cancelling", tone: "amber" },
  cancelled: { label: "Cancelled", tone: "red" },
  expired: { label: "Expired", tone: "muted" },
};

function StageBadge({ stage }: { stage: SubscriptionStage }) {
  return <ToneBadge tone={STAGES[stage].tone}>{STAGES[stage].label}</ToneBadge>;
}

function matches(row: PlatformSubscription, filter: Filter): boolean {
  if (filter === "all") return true;
  if (filter === "ended") {
    return row.stage === "cancelled" || row.stage === "expired";
  }

  return row.stage === filter;
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 text-sm">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right font-medium break-words text-foreground">
        {value}
      </span>
    </div>
  );
}

const INVOICE_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  paid: { label: "Paid", tone: "green" },
  pending: { label: "Unpaid", tone: "blue" },
  failed: { label: "Failed", tone: "red" },
  refunded: { label: "Refunded", tone: "muted" },
  partially_refunded: { label: "Part refunded", tone: "amber" },
};

function money(value: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(value);
}

function invoiceAmount(invoice: PlatformTenantInvoice): string {
  return money(invoice.amount, invoice.currency);
}

/**
 * Refund one invoice: the amount (everything left, by default), a reason the
 * customer and the audit log see, and whether to end the subscription now.
 */
function RefundForm({
  tenantId,
  invoice,
  onDone,
  onCancel,
}: {
  tenantId: string;
  invoice: PlatformTenantInvoice;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [amount, setAmount] = useState(invoice.refundable.toFixed(2));
  const [reason, setReason] = useState("");
  const [endAccess, setEndAccess] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>(
    {},
  );
  const [isSaving, startSaving] = useTransition();
  const value = Number(amount);
  const isFull =
    Math.round(value * 100) === Math.round(invoice.refundable * 100);

  function submit() {
    startSaving(async () => {
      const result = await refundTenantInvoiceAction({
        tenantId,
        invoiceId: invoice.id,
        amount: amount.trim() === "" ? Number.NaN : isFull ? null : value,
        reason,
        endAccess,
      });

      if (!result.success) {
        setErrors(result.fieldErrors ?? {});
        toast.error("Refund not issued", { description: result.message });
        return;
      }

      toast.success(`Refund on ${invoice.number}`, {
        description: result.message,
      });
      onDone();
    });
  }

  return (
    <div className="flex flex-col gap-3 bg-slate-50/70 px-3 py-3 dark:bg-muted/30">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[10rem_1fr]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`refund-amount-${invoice.id}`}>Amount</Label>
          <Input
            id={`refund-amount-${invoice.id}`}
            type="number"
            min={0.01}
            max={invoice.refundable}
            step={0.01}
            className="h-9 rounded-lg tabular-nums"
            aria-invalid={Boolean(errors.amount)}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
          <span className="text-xs text-muted-foreground">
            Up to {money(invoice.refundable, invoice.currency)}
          </span>
          {errors.amount?.[0] && (
            <span className="text-xs text-destructive">{errors.amount[0]}</span>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`refund-reason-${invoice.id}`}>Reason</Label>
          <Textarea
            id={`refund-reason-${invoice.id}`}
            rows={2}
            maxLength={500}
            placeholder="Shown to the customer and kept in the audit log"
            className="min-h-0 resize-none rounded-lg"
            aria-invalid={Boolean(errors.reason)}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          {errors.reason?.[0] && (
            <span className="text-xs text-destructive">{errors.reason[0]}</span>
          )}
        </div>
      </div>
      <label className="flex items-start gap-2 text-sm text-foreground">
        <Checkbox
          checked={endAccess}
          onCheckedChange={(checked) => setEndAccess(checked === true)}
          className="mt-0.5"
        />
        <span>
          Also cancel the subscription now and move the workspace to Free
          <span className="block text-xs text-muted-foreground">
            Leave unticked for a goodwill refund: the plan keeps running.
          </span>
        </span>
      </label>
      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          className="h-9 rounded-lg"
          disabled={isSaving}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          className="h-9 gap-1.5 rounded-lg"
          disabled={isSaving || !(value > 0)}
          onClick={submit}
        >
          {isSaving && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Refund {value > 0 ? money(value, invoice.currency) : ""}
        </Button>
      </div>
    </div>
  );
}

/**
 * Every invoice of the workspace, loaded when the popup opens, each with its
 * PDF. The download goes through /platform/billing/invoices/[id], which checks
 * the console gate and hands out a one-minute signed link.
 */
function TenantInvoices({ tenantId }: { tenantId: string }) {
  const [state, setState] = useState<
    | { kind: "loading" }
    | { kind: "error"; message: string }
    | { kind: "ready"; invoices: PlatformTenantInvoice[] }
  >({ kind: "loading" });
  const [refundingId, setRefundingId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => {
    setRefundingId(null);
    setReloadKey((key) => key + 1);
  }, []);

  useEffect(() => {
    let live = true;

    listTenantInvoicesAction({ tenantId })
      .then((result) => {
        if (!live) return;
        setState(
          result.success
            ? { kind: "ready", invoices: result.invoices }
            : { kind: "error", message: result.message },
        );
      })
      .catch(() => {
        if (live) {
          setState({
            kind: "error",
            message: "Couldn't load invoices. Check your connection.",
          });
        }
      });

    return () => {
      live = false;
    };
  }, [tenantId, reloadKey]);

  return (
    <section className="flex min-w-0 flex-col gap-2 border-t border-border pt-4">
      <h3 className="text-sm font-semibold text-foreground">
        Invoices
        {state.kind === "ready" && state.invoices.length > 0 && (
          <span className="ml-1.5 font-normal text-muted-foreground">
            {state.invoices.length}
          </span>
        )}
      </h3>

      {state.kind === "loading" && (
        <p className="flex items-center gap-2 py-1.5 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Loading invoices…
        </p>
      )}

      {state.kind === "error" && (
        <p className="py-1.5 text-sm text-destructive">{state.message}</p>
      )}

      {state.kind === "ready" && state.invoices.length === 0 && (
        <p className="py-1.5 text-sm text-muted-foreground">No invoices yet.</p>
      )}

      {state.kind === "ready" && state.invoices.length > 0 && (
        <ul className="max-h-72 divide-y divide-muted overflow-y-auto rounded-lg border border-border">
          {state.invoices.map((invoice) => {
            const status = INVOICE_STATUS[invoice.status] ?? {
              label: invoice.status,
              tone: "muted" as const,
            };

            return (
              <li key={invoice.id} className="flex flex-col">
                <div className="flex items-center gap-3 px-3 py-2.5 text-sm">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium text-foreground">
                      {invoice.number}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {formatDate(invoice.date)} · {invoice.plan} ·{" "}
                      {invoice.type === "one_time" ? "One-time" : "Recurring"}
                      {invoice.refunded > 0 &&
                        ` · ${money(invoice.refunded, invoice.currency)} refunded`}
                    </span>
                  </div>
                  <span className="shrink-0 tabular-nums text-foreground">
                    {invoiceAmount(invoice)}
                  </span>
                  <ToneBadge
                    tone={status.tone}
                    className="hidden sm:inline-flex"
                  >
                    {status.label}
                  </ToneBadge>
                  {invoice.hasPdf ? (
                    <Button
                      asChild
                      variant="outline"
                      size="icon"
                      className={PLATFORM_ICON_BUTTON}
                    >
                      <a
                        href={`/platform/billing/invoices/${invoice.id}`}
                        download
                        aria-label={`Download ${invoice.number} PDF`}
                        title="Download PDF"
                      >
                        <Download className="size-4" aria-hidden />
                      </a>
                    </Button>
                  ) : (
                    <span
                      className="inline-flex h-9 w-14 shrink-0 items-center justify-center text-xs whitespace-nowrap text-muted-foreground"
                      title="No PDF was stored for this invoice"
                    >
                      No PDF
                    </span>
                  )}
                  <Button
                    variant="outline"
                    size="icon"
                    className={PLATFORM_ICON_BUTTON}
                    disabled={invoice.refundable <= 0}
                    aria-label={`Refund ${invoice.number}`}
                    title={
                      invoice.refundable > 0
                        ? "Refund"
                        : (invoice.refundBlocked ?? "Can't be refunded")
                    }
                    aria-expanded={refundingId === invoice.id}
                    onClick={() =>
                      setRefundingId((current) =>
                        current === invoice.id ? null : invoice.id,
                      )
                    }
                  >
                    <Undo2 className="size-4" aria-hidden />
                  </Button>
                </div>
                {refundingId === invoice.id && (
                  <RefundForm
                    tenantId={tenantId}
                    invoice={invoice}
                    onDone={reload}
                    onCancel={() => setRefundingId(null)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function SubscriptionDetails({ row }: { row: PlatformSubscription }) {
  const showCancellation =
    row.stage === "cancelled" ||
    row.stage === "expired" ||
    row.stage === "cancelling";
  const paymentTrouble = row.paymentFailures > 0 || Boolean(row.graceEndsAt);

  return (
    <>
      <DialogHeader>
        <DialogTitle className={TEAM_DIALOG_TITLE}>
          {row.tenantName}
        </DialogTitle>
        <DialogDescription>
          {row.plan} plan{row.tenantSlug ? ` · /${row.tenantSlug}` : ""}
        </DialogDescription>
      </DialogHeader>

      {/* Two columns of facts, so the popup's width is used even when there
          is no cancellation or payment trouble to show beside them. */}
      <div className="grid min-w-0 grid-cols-1 gap-x-8 md:grid-cols-2">
        <section className="min-w-0 divide-y divide-muted">
          <Detail label="Status" value={<StageBadge stage={row.stage} />} />
          <Detail
            label="Owner"
            value={
              row.ownerEmail ? `${row.owner} (${row.ownerEmail})` : row.owner
            }
          />
          <Detail
            label="Seats"
            value={row.seats >= UNLIMITED_SEATS ? "Unlimited" : row.seats}
          />
          <Detail label="MRR" value={formatCurrency(row.mrr)} />
          <Detail label="Total paid" value={formatCurrency(row.lifetimePaid)} />
        </section>

        <section className="min-w-0 divide-y divide-muted border-t border-muted md:border-t-0">
          <Detail label="Started" value={formatDate(row.startedAt)} />
          <Detail
            label="Current period ends"
            value={formatDate(row.periodEnd)}
          />
          <Detail label="PayPal subscription" value={row.paypalId ?? "—"} />
          <Detail label="PayPal status" value={row.paypalStatus ?? "—"} />
          {row.nextPlan && (
            <Detail
              label="Scheduled change"
              value={`${row.nextPlan} on ${formatDate(row.nextPlanAt)}`}
            />
          )}
        </section>
      </div>

      {(showCancellation || paymentTrouble) && (
        <div className="grid min-w-0 grid-cols-1 gap-x-8 gap-y-4 border-t border-border pt-4 md:grid-cols-2">
          {showCancellation && (
            // Alone, a section takes the full width rather than half of it.
            <section
              className={cn("min-w-0", !paymentTrouble && "md:col-span-2")}
            >
              <h3 className="text-sm font-semibold text-foreground">
                Cancellation
              </h3>
              <div className="divide-y divide-muted">
                <Detail
                  label="Cancelled on"
                  value={formatDate(row.cancelledAt)}
                />
                <Detail
                  label={
                    row.cancelledByEmail
                      ? "Last billing change by"
                      : "Cancelled by"
                  }
                  value={
                    row.cancelledBy
                      ? row.cancelledByEmail
                        ? `${row.cancelledBy} (${row.cancelledByEmail})`
                        : row.cancelledBy
                      : "Not recorded"
                  }
                />
                {row.stage === "cancelling" && (
                  <Detail
                    label="Access ends"
                    value={formatDate(row.periodEnd)}
                  />
                )}
              </div>
            </section>
          )}

          {paymentTrouble && (
            <section
              className={cn("min-w-0", !showCancellation && "md:col-span-2")}
            >
              <h3 className="text-sm font-semibold text-foreground">
                Payment failures
              </h3>
              <div className="divide-y divide-muted">
                <Detail label="Failed attempts" value={row.paymentFailures} />
                <Detail
                  label="Last failure"
                  value={formatDate(row.lastPaymentFailureAt)}
                />
                <Detail
                  label="Grace period ends"
                  value={formatDate(row.graceEndsAt)}
                />
              </div>
            </section>
          )}
        </div>
      )}

      <TenantInvoices tenantId={row.tenantId} />
    </>
  );
}

export function SubscriptionsTable({
  subscriptions,
}: {
  subscriptions: PlatformSubscription[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const searched = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return subscriptions.filter(
      (row) =>
        !needle ||
        [
          row.tenantName,
          row.tenantSlug,
          row.owner,
          row.ownerEmail,
          row.cancelledBy ?? "",
          row.paypalId ?? "",
        ].some((text) => text.toLowerCase().includes(needle)),
    );
  }, [subscriptions, query]);

  const rows = searched.filter((row) => matches(row, filter));
  const selected = subscriptions.find((row) => row.id === selectedId);
  const { pageRows, resetPage, footer } = useTablePagination(rows);

  return (
    <div className="flex flex-col gap-4 min-h-0 flex-1">
      {/* One toolbar: status tabs on the left, search on the right. */}
      <div
        className={cn(
          PLATFORM_CARD,
          "flex shrink-0 flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between",
        )}
      >
        <div className="min-w-0">
          <FilterTabs
            label="Subscription status"
            value={filter}
            onChange={(value) => {
              setFilter(value);
              resetPage();
            }}
            options={FILTERS.map((item) => ({
              ...item,
              count: searched.filter((row) => matches(row, item.value)).length,
            }))}
          />
        </div>
        <div className="w-full lg:max-w-72">
          <SearchField
            value={query}
            onChange={(value) => {
              setQuery(value);
              resetPage();
            }}
            label="Search subscriptions"
            placeholder="Search workspace, owner…"
          />
        </div>
      </div>

      <DataTable
        rows={pageRows}
        rowKey={(row) => row.id}
        empty="No subscriptions match."
        scrollLabel="Subscriptions"
        summary={
          <>
            {rows.length} subscription{rows.length === 1 ? "" : "s"}
            <span className="text-xs font-normal text-muted-foreground">
              {formatCurrency(rows.reduce((sum, row) => sum + row.mrr, 0))} / mo
              in total
            </span>
          </>
        }
        footer={
          <TablePaginationFooter
            {...footer}
            noun={{ one: "subscription", other: "subscriptions" }}
          />
        }
        columns={[
          {
            key: "workspace",
            header: "Workspace",
            primary: true,
            cell: (row) => (
              <div className="flex min-w-0 items-center gap-3">
                <Avatar className="size-9 after:border-transparent">
                  <AvatarFallback className="bg-slate-100 text-xs font-bold text-slate-600">
                    {getInitials(row.tenantName, row.tenantSlug)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold">
                    {row.tenantName}
                  </span>
                  <span className="truncate text-xs text-slate-500">
                    {row.ownerEmail || row.owner}
                  </span>
                </div>
              </div>
            ),
          },
          {
            key: "plan",
            header: "Plan",
            cell: (row) => <ToneBadge tone="muted">{row.plan}</ToneBadge>,
          },
          {
            key: "status",
            header: "Status",
            cell: (row) => <StageBadge stage={row.stage} />,
          },
          {
            key: "mrr",
            header: "MRR",
            cell: (row) => (
              <span className="font-semibold tabular-nums">
                {formatCurrency(row.mrr)}
              </span>
            ),
          },
          {
            key: "period",
            header: "Period ends",
            cell: (row) => (
              <span className="flex items-center gap-2 whitespace-nowrap text-slate-600">
                <CalendarClock
                  className="size-4 shrink-0 text-slate-400"
                  strokeWidth={1.75}
                  aria-hidden
                />
                {formatDate(row.periodEnd)}
              </span>
            ),
          },
          {
            key: "cancelled",
            header: "Cancelled",
            cell: (row) =>
              row.cancelledAt || row.stage === "cancelling" ? (
                <div className="flex flex-col">
                  <span>{formatDate(row.cancelledAt)}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {row.cancelledBy ?? "Not recorded"}
                  </span>
                </div>
              ) : (
                <span className="text-muted-foreground">—</span>
              ),
          },
          {
            key: "details",
            header: <span className="sr-only">Details</span>,
            align: "right",
            cell: (row) => (
              <Button
                variant="outline"
                size="icon"
                className={PLATFORM_ICON_BUTTON}
                aria-label={`View ${row.tenantName} subscription`}
                onClick={() => setSelectedId(row.id)}
              >
                <Eye className="size-4" aria-hidden />
              </Button>
            ),
          },
        ]}
      />

      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelectedId(null)}
      >
        <DialogContent
          className={cn(
            "max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl min-w-0 overflow-x-hidden overflow-y-auto sm:max-w-3xl",
            TEAM_DIALOG_CONTENT,
          )}
        >
          {selected && <SubscriptionDetails row={selected} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
