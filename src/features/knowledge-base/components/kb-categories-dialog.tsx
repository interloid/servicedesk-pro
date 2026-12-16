"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Check,
  FolderCog,
  Loader2,
  PencilLine,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { DASHBOARD_BUTTON } from "@/components/shared/dashboard-ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  createKbCategoryAction,
  deleteKbCategoryAction,
  reorderKbCategoriesAction,
  updateKbCategoryAction,
} from "@/features/knowledge-base/actions/kb.actions";
import {
  KB_CATEGORY_DESCRIPTION_MAX,
  KB_CATEGORY_MAX,
  checkKbCategory,
  type KbCategory,
} from "@/features/knowledge-base/knowledge-base";
import { cn } from "@/lib/utils";

/**
 * Workspace Admins and Managers manage the workspace's categories here: add,
 * rename, describe, reorder and delete. The order is the help center's order.
 * The database refuses to delete a category that still holds articles, and
 * renames it on its articles (tables/34_kb_categories.sql).
 */
export function KbCategoriesDialog({
  tenant,
  categories,
}: {
  tenant: string;
  categories: KbCategory[];
}) {
  const router = useRouter();
  const ids = { name: useId(), description: useId() };
  const [list, setList] = useState(categories);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Fresh data from the server replaces the local copy.
  const [loaded, setLoaded] = useState(categories);
  if (loaded !== categories) {
    setLoaded(categories);
    setList(categories);
  }

  function run(key: string, task: () => Promise<boolean>) {
    setBusy(key);
    startTransition(async () => {
      const ok = await task();
      setBusy(null);
      if (ok) router.refresh();
    });
  }

  function add(event: React.FormEvent) {
    event.preventDefault();
    const checked = checkKbCategory({ name, description });
    if (!checked.ok) {
      toast.error(checked.error);
      return;
    }

    run("add", async () => {
      const result = await createKbCategoryAction(tenant, checked.value);
      if (!result.success) {
        toast.error(result.error);
        return false;
      }
      toast.success(`Added "${result.data.name}".`);
      setName("");
      setDescription("");
      return true;
    });
  }

  function move(index: number, by: -1 | 1) {
    const next = [...list];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    const previous = list;
    setList(next);

    run(`move:${item.id}`, async () => {
      const result = await reorderKbCategoriesAction(
        tenant,
        next.map((category) => category.id),
      );
      if (!result.success) {
        setList(previous);
        toast.error(result.error);
        return false;
      }
      return true;
    });
  }

  function remove(category: KbCategory) {
    run(`delete:${category.id}`, async () => {
      const result = await deleteKbCategoryAction(tenant, category.id);
      if (!result.success) {
        toast.error(result.error);
        return false;
      }
      toast.success(`Deleted "${category.name}".`);
      return true;
    });
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className={DASHBOARD_BUTTON}>
          <FolderCog aria-hidden />
          Categories
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90vh] flex-col gap-5 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Categories</DialogTitle>
          <DialogDescription>
            Your workspace&apos;s article categories. The help center lists them
            in this order, with their descriptions.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={add}
          className="grid gap-3 rounded-lg border bg-slate-50/70 p-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] sm:items-end"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={ids.name}>New category</Label>
            <Input
              id={ids.name}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={KB_CATEGORY_MAX}
              placeholder="Shipping"
              className="bg-white"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={ids.description}>
              Description <span className="text-slate-500">(optional)</span>
            </Label>
            <Input
              id={ids.description}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={KB_CATEGORY_DESCRIPTION_MAX}
              placeholder="Delivery times and tracking"
              className="bg-white"
            />
          </div>
          <Button type="submit" disabled={pending || !name.trim()}>
            {busy === "add" ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <Plus aria-hidden />
            )}
            Add
          </Button>
        </form>

        <ul className="-mx-1 flex min-h-0 flex-col gap-2 overflow-y-auto px-1">
          {list.length === 0 && (
            <li className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-slate-500">
              No categories yet. Add one above.
            </li>
          )}
          {list.map((category, index) =>
            editing === category.id ? (
              <CategoryEditRow
                key={category.id}
                tenant={tenant}
                category={category}
                onDone={(saved) => {
                  setEditing(null);
                  if (saved) router.refresh();
                }}
              />
            ) : (
              <li
                key={category.id}
                className="flex items-center gap-3 rounded-lg border bg-white px-3 py-2.5"
              >
                <div className="flex flex-col">
                  <IconButton
                    label={`Move ${category.name} up`}
                    disabled={pending || index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp />
                  </IconButton>
                  <IconButton
                    label={`Move ${category.name} down`}
                    disabled={pending || index === list.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown />
                  </IconButton>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {category.name}
                  </p>
                  <p
                    className={cn(
                      "truncate text-xs",
                      category.description
                        ? "text-slate-500"
                        : "text-slate-400 italic",
                    )}
                  >
                    {category.description || "No description"}
                  </p>
                </div>

                <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                  {category.articleCount === 1
                    ? "1 article"
                    : `${category.articleCount} articles`}
                </span>

                <IconButton
                  label={`Edit ${category.name}`}
                  disabled={pending}
                  onClick={() => setEditing(category.id)}
                >
                  <PencilLine />
                </IconButton>

                {category.articleCount > 0 ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      {/* A disabled button gets no hover, so the span does. */}
                      <span tabIndex={0} className="rounded-md">
                        <IconButton
                          label={`Delete ${category.name}`}
                          disabled
                          onClick={() => {}}
                        >
                          <Trash2 />
                        </IconButton>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>
                      Move its articles to another category first.
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  <IconButton
                    label={`Delete ${category.name}`}
                    disabled={pending}
                    onClick={() => remove(category)}
                    className="hover:bg-red-50 hover:text-red-700"
                  >
                    {busy === `delete:${category.id}` ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Trash2 />
                    )}
                  </IconButton>
                )}
              </li>
            ),
          )}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

function CategoryEditRow({
  tenant,
  category,
  onDone,
}: {
  tenant: string;
  category: KbCategory;
  onDone: (saved: boolean) => void;
}) {
  const [name, setName] = useState(category.name);
  const [description, setDescription] = useState(category.description);
  const [pending, startTransition] = useTransition();

  function save(event: React.FormEvent) {
    event.preventDefault();
    const checked = checkKbCategory({ name, description });
    if (!checked.ok) {
      toast.error(checked.error);
      return;
    }

    startTransition(async () => {
      const result = await updateKbCategoryAction(
        tenant,
        category.id,
        checked.value,
      );
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(
        checked.value.name !== category.name && category.articleCount > 0
          ? `Saved. Its ${category.articleCount === 1 ? "article now shows" : "articles now show"} the new name.`
          : "Category saved.",
      );
      onDone(true);
    });
  }

  return (
    <li className="rounded-lg border border-brand-200 bg-brand-50/40 p-3">
      <form onSubmit={save} className="flex flex-col gap-2 sm:flex-row">
        <Input
          aria-label="Category name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={KB_CATEGORY_MAX}
          className="bg-white sm:w-48"
          autoFocus
        />
        <Input
          aria-label="Category description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={KB_CATEGORY_DESCRIPTION_MAX}
          placeholder="Description (optional)"
          className="min-w-0 flex-1 bg-white"
        />
        <div className="flex gap-2">
          <Button type="submit" size="sm" className="h-9" disabled={pending}>
            {pending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <Check aria-hidden />
            )}
            Save
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-9"
            disabled={pending}
            onClick={() => onDone(false)}
          >
            <X aria-hidden />
            Cancel
          </Button>
        </div>
      </form>
    </li>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  className,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex size-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-foreground disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4",
        className,
      )}
    >
      {children}
    </button>
  );
}
