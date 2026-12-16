"use client";

import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  Eye,
  FileText,
  Folder,
  Info,
  Loader2,
  Lock,
  PencilLine,
  Plus,
  Save,
  Send,
  Settings,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { useDateFormat } from "@/components/shared/date-format-provider";
import {
  DASHBOARD_BUTTON,
  DASHBOARD_CARD,
  DASHBOARD_ICON_TILE,
} from "@/components/shared/dashboard-ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import {
  createKbArticleAction,
  createKbCategoryAction,
  deleteKbArticleAction,
  updateKbArticleAction,
} from "@/features/knowledge-base/actions/kb.actions";
import { ArticleMarkdown } from "@/features/knowledge-base/components/article-markdown";
import {
  KB_BODY_MAX,
  KB_CATEGORY_MAX,
  KB_STATUS_LABEL,
  KB_TITLE_MAX,
  checkKbArticle,
  type KbArticle,
  type KbStatus,
} from "@/features/knowledge-base/knowledge-base";
import { cn } from "@/lib/utils";

const BODY_PLACEHOLDER = [
  "Write your article content in Markdown…",
  "",
  "## Heading",
  "- List item",
  "**Bold text**",
  "[Link text](https://…)",
].join("\n");

const FORMATTING_GUIDE: [syntax: string, meaning: string][] = [
  ["##", "Heading"],
  ["-", "Bullet list"],
  ["**text**", "Bold text"],
  ["[text](url)", "Link"],
  ["![alt](url)", "Image"],
];

function statusNote(status: KbStatus, canPublish: boolean) {
  if (status === "published") {
    return "Published articles appear in the portal's help center, and the portal assistant answers from them.";
  }
  return canPublish
    ? "Draft articles are only visible to your team. Publish to make it available to customers."
    : "Draft articles are only visible to your team. A Workspace Admin or Manager publishes them to customers.";
}

/**
 * Writes and publishes one article. Agents save drafts; Workspace Admins and
 * Managers also publish, update a live article and unpublish it. The database
 * enforces the same split (policies/32_kb_articles.sql), so this only decides
 * which buttons to draw.
 */
export function KbArticleEditor({
  tenant,
  article,
  categories,
  canPublish,
  currentUserId,
}: {
  tenant: string;
  /** null for a new article. */
  article: KbArticle | null;
  /** The workspace's categories, in its order. */
  categories: string[];
  canPublish: boolean;
  currentUserId: string;
}) {
  const router = useRouter();
  const dates = useDateFormat();
  const ids = {
    title: useId(),
    category: useId(),
    body: useId(),
  };

  const [title, setTitle] = useState(article?.title ?? "");
  const [category, setCategory] = useState(article?.category ?? "");
  const [body, setBody] = useState(article?.body ?? "");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [pending, startTransition] = useTransition();
  const [saving, setSaving] = useState<KbStatus | "delete" | null>(null);

  const status: KbStatus = article?.status ?? "draft";
  const isPublished = status === "published";
  // An agent can't touch a live article; the database would hide it anyway.
  const readOnly = isPublished && !canPublish;
  const canDelete =
    article !== null &&
    (canPublish || (status === "draft" && article.authorId === currentUserId));
  const dirty =
    !article ||
    title !== article.title ||
    category !== article.category ||
    body !== article.body;

  function save(nextStatus: KbStatus) {
    const input = {
      title,
      category,
      body,
      status: nextStatus,
    };
    const checked = checkKbArticle(input);

    if (!checked.ok) {
      toast.error(checked.error);
      return;
    }

    setSaving(nextStatus);
    startTransition(async () => {
      const result = article
        ? await updateKbArticleAction(tenant, article.id, input)
        : await createKbArticleAction(tenant, input);
      setSaving(null);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success(
        nextStatus === "published"
          ? isPublished
            ? "Article updated."
            : "Article published."
          : isPublished
            ? "Article unpublished. It's a draft again."
            : "Draft saved.",
      );

      if (!article && result.data) {
        router.replace(`/${tenant}/kb/${result.data.id}`);
      } else {
        router.refresh();
      }
    });
  }

  function remove() {
    if (!article) return;

    setSaving("delete");
    startTransition(async () => {
      const result = await deleteKbArticleAction(tenant, article.id);
      setSaving(null);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success("Article deleted.");
      router.replace(`/${tenant}/kb`);
    });
  }

  return (
    <div className="h-full overflow-y-auto p-4 font-sans text-slate-900 sm:p-6 lg:p-8">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <div className="flex flex-col gap-3">
          <Link
            href={`/${tenant}/kb`}
            className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Knowledge base
          </Link>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <span className={cn(DASHBOARD_ICON_TILE, "size-14 rounded-xl")}>
                <FileText className="size-6" strokeWidth={1.75} aria-hidden />
              </span>
              <div className="min-w-0">
                <h1 className="truncate font-heading text-[1.75rem] leading-tight font-bold tracking-tight text-foreground">
                  {article ? "Edit article" : "Create article"}
                </h1>
                <p className="text-sm text-slate-500 sm:text-[15px]">
                  {article
                    ? "Change this article in your knowledge base."
                    : "Add a new article to your knowledge base."}
                </p>
              </div>
            </div>

            {!readOnly && (
              <div className="flex flex-wrap items-center gap-3">
                {isPublished ? (
                  <Button
                    variant="outline"
                    className={DASHBOARD_BUTTON}
                    disabled={pending}
                    onClick={() => save("draft")}
                  >
                    {saving === "draft" ? (
                      <Loader2 className="animate-spin" aria-hidden />
                    ) : (
                      <Save aria-hidden />
                    )}
                    Unpublish
                  </Button>
                ) : (
                  <Button
                    variant={canPublish ? "outline" : "default"}
                    className={DASHBOARD_BUTTON}
                    disabled={pending || (!dirty && article !== null)}
                    onClick={() => save("draft")}
                  >
                    {saving === "draft" ? (
                      <Loader2 className="animate-spin" aria-hidden />
                    ) : (
                      <Save aria-hidden />
                    )}
                    Save as draft
                  </Button>
                )}

                {canPublish && (
                  <Button
                    className={DASHBOARD_BUTTON}
                    disabled={pending || (isPublished && !dirty)}
                    onClick={() => save("published")}
                  >
                    {saving === "published" ? (
                      <Loader2 className="animate-spin" aria-hidden />
                    ) : (
                      <Send aria-hidden />
                    )}
                    {isPublished ? "Update article" : "Publish"}
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        {readOnly && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
            This article is published. Only Workspace Admins and Managers can
            change or unpublish it.
          </p>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <section className={cn(DASHBOARD_CARD, "flex flex-col gap-6 p-6")}>
            <CardHeading icon={FileText} title="Article details" />

            <div className="flex flex-col gap-2">
              <FieldLabel htmlFor={ids.title}>Title</FieldLabel>
              <Input
                id={ids.title}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={KB_TITLE_MAX}
                placeholder="Enter a clear and concise title"
                disabled={readOnly}
                className="h-11"
              />
            </div>

            <div className="flex flex-col gap-2">
              <FieldLabel htmlFor={ids.category}>Category</FieldLabel>
              <CategoryPicker
                id={ids.category}
                tenant={tenant}
                value={category}
                onChange={setCategory}
                categories={categories}
                canAdd={canPublish}
                disabled={readOnly}
              />
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <FieldLabel htmlFor={ids.body}>Content</FieldLabel>
                <div
                  role="tablist"
                  aria-label="Content view"
                  className="flex items-center gap-1 rounded-lg border bg-slate-100/70 p-0.5"
                >
                  {(
                    [
                      ["write", "Write", PencilLine],
                      ["preview", "Preview", Eye],
                    ] as const
                  ).map(([value, label, Icon]) => (
                    <button
                      key={value}
                      type="button"
                      role="tab"
                      aria-selected={tab === value}
                      onClick={() => setTab(value)}
                      className={cn(
                        "flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-600",
                        tab === value &&
                          "bg-white text-foreground shadow-xs ring-1 ring-border",
                      )}
                    >
                      <Icon className="size-3.5" aria-hidden />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {tab === "write" && !readOnly ? (
                <Textarea
                  id={ids.body}
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  maxLength={KB_BODY_MAX}
                  rows={14}
                  placeholder={BODY_PLACEHOLDER}
                  className="min-h-80 resize-y px-4 py-3 font-mono text-sm leading-6"
                />
              ) : (
                <div className="min-h-80 rounded-lg border bg-white px-5 py-4">
                  {body.trim() ? (
                    <ArticleMarkdown>{body}</ArticleMarkdown>
                  ) : (
                    <p className="text-sm text-slate-500">
                      Nothing to show yet.
                    </p>
                  )}
                </div>
              )}
              <p className="text-right text-xs text-slate-500">
                Markdown is supported
              </p>
            </div>
          </section>

          <div className="flex h-fit flex-col gap-6">
            <section className={cn(DASHBOARD_CARD, "flex flex-col gap-5 p-6")}>
              <CardHeading icon={Settings} title="Article settings" />

              <div className="flex flex-col gap-2">
                <span className="text-sm font-semibold text-foreground">
                  Status
                </span>
                <div className="flex h-11 items-center gap-2.5 rounded-lg border bg-white px-3 text-sm font-medium">
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      isPublished ? "bg-brand-600" : "bg-slate-400",
                    )}
                    aria-hidden
                  />
                  {KB_STATUS_LABEL[status]}
                </div>
                <p className="flex items-start gap-2 rounded-lg bg-brand-50 px-3 py-2.5 text-sm leading-relaxed text-brand-800 ring-1 ring-brand-100">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {statusNote(status, canPublish)}
                </p>
              </div>

              {article && (
                <dl className="space-y-3 border-t pt-4 text-sm">
                  <Detail
                    label="Author"
                    value={article.authorName ?? "Former member"}
                  />
                  <Detail
                    label="Created"
                    value={dates.date(article.createdAt)}
                  />
                  <Detail
                    label="Last changed"
                    value={`${dates.date(article.updatedAt)}${
                      article.updatedByName
                        ? ` by ${article.updatedByName}`
                        : ""
                    }`}
                  />
                  {article.publishedAt && (
                    <Detail
                      label="Published"
                      value={`${dates.date(article.publishedAt)}${
                        article.publishedByName
                          ? ` by ${article.publishedByName}`
                          : ""
                      }`}
                    />
                  )}
                </dl>
              )}

              {canDelete && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="outline"
                      className="w-full border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                      disabled={pending}
                    >
                      {saving === "delete" ? (
                        <Loader2 className="animate-spin" aria-hidden />
                      ) : (
                        <Trash2 aria-hidden />
                      )}
                      Delete article
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete this article?</AlertDialogTitle>
                      <AlertDialogDescription>
                        {isPublished
                          ? "It disappears from the help center and the assistant stops using it. This can't be undone."
                          : "The draft is removed for everyone. This can't be undone."}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Keep it</AlertDialogCancel>
                      <AlertDialogAction variant="destructive" onClick={remove}>
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </section>

            <section className={cn(DASHBOARD_CARD, "flex flex-col gap-4 p-6")}>
              <CardHeading icon={BookOpen} title="Formatting guide" />
              <p className="text-sm text-slate-600">
                Use Markdown to format your article:
              </p>
              <dl className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-2.5 text-sm">
                {FORMATTING_GUIDE.map(([syntax, meaning]) => (
                  <div key={syntax} className="contents">
                    <dt>
                      <code className="rounded-md border bg-slate-50 px-2 py-1 font-mono text-[13px] text-foreground">
                        {syntax}
                      </code>
                    </dt>
                    <dd className="text-slate-700">{meaning}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

function CardHeading({
  icon: Icon,
  title,
}: {
  icon: LucideIcon;
  title: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className={cn(DASHBOARD_ICON_TILE, "size-9 rounded-full")}>
        <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
      </span>
      <h2 className="font-heading text-lg font-bold tracking-tight text-foreground">
        {title}
      </h2>
    </div>
  );
}

function FieldLabel({
  htmlFor,
  children,
}: {
  htmlFor: string;
  children: string;
}) {
  return (
    <Label htmlFor={htmlFor} className="gap-0.5 text-sm font-semibold">
      {children}
      <span className="text-red-600" aria-hidden>
        *
      </span>
    </Label>
  );
}

/**
 * Picks one of the workspace's categories. Workspace Admins and Managers can
 * also add one from what they typed; it joins the end of the list.
 */
function CategoryPicker({
  id,
  tenant,
  value,
  onChange,
  categories,
  canAdd,
  disabled,
}: {
  id: string;
  tenant: string;
  value: string;
  onChange: (value: string) => void;
  categories: string[];
  canAdd: boolean;
  disabled: boolean;
}) {
  const router = useRouter();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const [adding, startAdding] = useTransition();

  const options = [
    ...categories,
    ...added.filter((name) => !categories.includes(name)),
  ];
  // An article whose category was renamed elsewhere since the page loaded.
  if (value && !options.includes(value)) options.push(value);

  const typed = search.trim().slice(0, KB_CATEGORY_MAX);
  const isNew =
    canAdd &&
    typed !== "" &&
    !options.some((name) => name.toLowerCase() === typed.toLowerCase());

  function choose(next: string) {
    onChange(next);
    setSearch("");
    setOpen(false);
  }

  function add() {
    startAdding(async () => {
      const result = await createKbCategoryAction(tenant, {
        name: typed,
        description: "",
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setAdded((current) => [...current, result.data.name]);
      choose(result.data.name);
      toast.success(`Added the category "${result.data.name}".`);
      router.refresh();
    });
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          disabled={disabled}
          className="flex h-11 w-full max-w-sm items-center gap-2.5 rounded-lg border border-input bg-white px-3 text-left text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Folder className="size-4 shrink-0 text-slate-500" aria-hidden />
          <span
            className={cn(
              "min-w-0 flex-1 truncate",
              !value && "text-muted-foreground",
            )}
          >
            {value || "Select a category"}
          </span>
          <ChevronDown className="size-4 shrink-0 text-slate-500" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) p-0"
      >
        <Command>
          <CommandInput
            placeholder={
              canAdd ? "Search or add a category" : "Search categories"
            }
            value={search}
            onValueChange={setSearch}
            maxLength={KB_CATEGORY_MAX}
          />
          <CommandList id={listId}>
            <CommandEmpty>
              {canAdd
                ? "No matching category."
                : "No matching category. A Workspace Admin or Manager can add one."}
            </CommandEmpty>
            <CommandGroup>
              {options.map((name) => (
                <CommandItem
                  key={name}
                  value={name}
                  onSelect={() => choose(name)}
                >
                  <Check
                    className={cn(
                      "size-4",
                      value === name ? "opacity-100" : "opacity-0",
                    )}
                    aria-hidden
                  />
                  {name}
                </CommandItem>
              ))}
              {isNew && (
                <CommandItem
                  value={`add ${typed}`}
                  disabled={adding}
                  onSelect={add}
                >
                  {adding ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <Plus className="size-4" aria-hidden />
                  )}
                  Add &ldquo;{typed}&rdquo;
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-foreground">{value}</dd>
    </div>
  );
}
