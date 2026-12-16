"use client";

import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  ImagePlus,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import Image from "next/image";
import { useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, fieldAria } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Badge, Card, Notice, PageHeader } from "@/components/ui/misc";
import { NumericInput } from "@/components/ui/numeric-input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { formatMoney } from "@/lib/format";
import { resizeForUpload } from "@/lib/menu-image";
import { cn, omit } from "@/lib/utils";
import { MENU_IMAGE_MAX_BYTES, MENU_IMAGE_TYPES, MENU_TAGS, categorySchema, itemSchema, type MenuTag } from "@/lib/validation/menu";
import { Tooltip } from "@/components/ui/tooltip";
import { deleteCategory, deleteItem, reorderCategories, saveCategory, saveItem, setCategoryActive, setItemAvailable, setItemFeatured } from "./actions";

export interface MenuCategory {
  id: string;
  name: string;
  description: string;
  isActive: boolean;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  priceMinor: number;
  imageUrl: string | null;
  tags: string[];
  isAvailable: boolean;
  isFeatured: boolean;
}

interface Props {
  slug: string;
  categories: MenuCategory[];
  items: MenuItem[];
  canEdit: boolean;
}

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "available", label: "Available" },
  { value: "unavailable", label: "Unavailable" },
  { value: "featured", label: "Featured" },
] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number]["value"];
const matchesStatus = (i: MenuItem, s: StatusFilter) =>
  s === "all" || (s === "available" ? i.isAvailable : s === "unavailable" ? !i.isAvailable : i.isFeatured);

const tagLabel = (v: string) => MENU_TAGS.find((t) => t.value === v)?.label ?? v;

export function MenuEditor({ slug, categories, items, canEdit }: Props) {
  const [selected, setSelected] = useState<string | "all">("all");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [catDialog, setCatDialog] = useState<MenuCategory | "new" | null>(null);
  const [itemDialog, setItemDialog] = useState<MenuItem | "new" | null>(null);
  const [, startTransition] = useTransition();

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of items) m.set(i.categoryId, (m.get(i.categoryId) ?? 0) + 1);
    return m;
  }, [items]);

  const q = query.trim().toLowerCase();
  const inScope = items.filter((i) => (selected === "all" || i.categoryId === selected) && (!q || i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q)));
  const visible = inScope.filter((i) => matchesStatus(i, status));
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? "";

  const move = (index: number, dir: -1 | 1) => {
    const ids = categories.map((c) => c.id);
    const j = index + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j]!, ids[index]!];
    startTransition(async () => {
      const res = await reorderCategories(slug, ids);
      if (!res.ok) toast.error(res.error);
    });
  };

  if (categories.length === 0) {
    return (
      <div className="grid gap-6 animate-fade-up">
        <PageHeader title="Menu" description="Your dishes, prices and photos, organised in categories." />
        <Card className="flex flex-col items-center px-6 py-16 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand">
            <UtensilsCrossed className="size-5" />
          </div>
          <p className="mt-4 font-semibold">Start your menu with a category</p>
          <p className="mt-1 max-w-sm text-sm text-muted">For example Chai, Breakfast, Desserts. You&apos;ll add dishes with prices and photos next.</p>
          {canEdit && (
            <Button className="mt-5" onClick={() => setCatDialog("new")}>
              <Plus className="size-4" /> Add first category
            </Button>
          )}
        </Card>
        <CategoryDialog slug={slug} value={catDialog} onClose={() => setCatDialog(null)} onCreated={setSelected} />
      </div>
    );
  }

  return (
    <div className="grid gap-6 animate-fade-up">
      <PageHeader
        title="Menu"
        description={`${items.length} ${items.length === 1 ? "item" : "items"} in ${categories.length} ${categories.length === 1 ? "category" : "categories"}.`}
        actions={
          canEdit && (
            <Button onClick={() => setItemDialog("new")}>
              <Plus className="size-4" /> Add item
            </Button>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Category rail */}
        <Card className="h-fit p-2 lg:sticky lg:top-20">
          <div className="flex items-center justify-between px-2 pb-2 pt-1">
            <p className="text-xs font-medium text-muted">Categories</p>
            {canEdit && (
              <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setCatDialog("new")}>
                <Plus className="size-3.5" /> New
              </Button>
            )}
          </div>
          <nav className="grid gap-0.5">
            <CategoryButton active={selected === "all"} onClick={() => setSelected("all")} label="All items" count={items.length} />
            {categories.map((c, i) => (
              <div key={c.id} className="group relative">
                <CategoryButton
                  active={selected === c.id}
                  onClick={() => setSelected(c.id)}
                  label={c.name}
                  count={counts.get(c.id) ?? 0}
                  hidden={!c.isActive}
                />
                {canEdit && (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      aria-label={`Options for ${c.name}`}
                      className="absolute right-1 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-subtle opacity-0 transition hover:bg-surface hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
                    >
                      <MoreHorizontal className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem onSelect={() => setCatDialog(c)}>
                        <Pencil /> Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={i === 0} onSelect={() => move(i, -1)}>
                        <ArrowUp /> Move up
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={i === categories.length - 1} onSelect={() => move(i, 1)}>
                        <ArrowDown /> Move down
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          startTransition(async () => {
                            const res = await setCategoryActive(slug, c.id, !c.isActive);
                            if (res.ok) toast.success(c.isActive ? `${c.name} hidden` : `${c.name} visible again`);
                            else toast.error(res.error);
                          })
                        }
                      >
                        {c.isActive ? <EyeOff /> : <Eye />} {c.isActive ? "Hide category" : "Show category"}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-danger"
                        onSelect={() =>
                          startTransition(async () => {
                            const res = await deleteCategory(slug, c.id);
                            if (res.ok) {
                              toast.success("Category deleted");
                              if (selected === c.id) setSelected("all");
                            } else toast.error(res.error);
                          })
                        }
                      >
                        <Trash2 /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            ))}
          </nav>
        </Card>

        {/* Items */}
        <div className="grid content-start gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="sm:w-72">
              <Input
                type="search"
                aria-label="Search the menu"
                placeholder="Search dishes, e.g. karak chai"
                maxLength={60}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                leading={<Search className="size-4" />}
              />
            </div>
            <div role="group" aria-label="Filter by status" className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-lg border border-line bg-surface-2/60 p-1">
              {STATUS_FILTERS.map((f) => {
                const active = status === f.value;
                const n = inScope.filter((i) => matchesStatus(i, f.value)).length;
                return (
                  <button
                    key={f.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatus(f.value)}
                    className={cn(
                      "flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors focus-visible:outline-offset-[-2px]",
                      active ? "bg-surface text-ink shadow-card" : "text-muted hover:bg-surface hover:text-ink",
                    )}
                  >
                    {f.label}
                    <span className="text-xs tabular-nums text-subtle">{n}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {visible.length === 0 ? (
            <Card className="flex flex-col items-center px-6 py-14 text-center">
              <p className="font-medium">
                {q
                  ? "No dishes match your search"
                  : inScope.length > 0
                    ? `No ${STATUS_FILTERS.find((f) => f.value === status)!.label.toLowerCase()} dishes here`
                    : "No items in this category yet"}
              </p>
              <p className="mt-1 text-sm text-muted">
                {q ? "Try another word." : inScope.length > 0 ? "Pick another filter to see the rest." : "Add the first dish with its price and a photo."}
              </p>
              {canEdit && !q && inScope.length === 0 && (
                <Button variant="secondary" size="sm" className="mt-4" onClick={() => setItemDialog("new")}>
                  <Plus className="size-3.5" /> Add item
                </Button>
              )}
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {visible.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  category={selected === "all" ? catName(item.categoryId) : null}
                  canEdit={canEdit}
                  onEdit={() => setItemDialog(item)}
                  onToggle={async (available) => {
                    const res = await setItemAvailable(slug, item.id, available);
                    if (res.ok) toast.success(available ? `${item.name} is available` : `${item.name} is unavailable`);
                    else toast.error(res.error);
                  }}
                  onFeature={async (featured) => {
                    const res = await setItemFeatured(slug, item.id, featured);
                    if (res.ok) toast.success(featured ? `${item.name} is featured` : `${item.name} is no longer featured`);
                    else toast.error(res.error);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <CategoryDialog slug={slug} value={catDialog} onClose={() => setCatDialog(null)} onCreated={setSelected} />
      <ItemDialog
        slug={slug}
        value={itemDialog}
        categories={categories}
        defaultCategory={selected === "all" ? categories[0]!.id : selected}
        onClose={() => setItemDialog(null)}
      />
    </div>
  );
}

function CategoryButton({ active, onClick, label, count, hidden }: { active: boolean; onClick: () => void; label: string; count: number; hidden?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex h-9 w-full items-center gap-2 rounded-md px-2.5 pr-9 text-left text-sm transition-colors",
        active ? "bg-brand-soft font-medium text-brand" : "text-muted hover:bg-surface-2 hover:text-ink",
      )}
    >
      <span className={cn("flex-1 truncate", hidden && "line-through opacity-70")}>{label}</span>
      {hidden && <EyeOff className="size-3.5 shrink-0" />}
      <span className="text-xs tabular-nums opacity-80">{count}</span>
    </button>
  );
}

function ItemCard({
  item,
  category,
  canEdit,
  onEdit,
  onToggle,
  onFeature,
}: {
  item: MenuItem;
  category: string | null;
  canEdit: boolean;
  onEdit: () => void;
  onToggle: (available: boolean) => Promise<void>;
  onFeature: (featured: boolean) => Promise<void>;
}) {
  // Flip at once; the refreshed item replaces it, or it falls back if the save failed.
  const [featured, setFeatured] = useOptimistic(item.isFeatured);
  const [available, setAvailable] = useOptimistic(item.isAvailable);
  const [, startTransition] = useTransition();
  const feature = () =>
    startTransition(async () => {
      setFeatured(!featured);
      await onFeature(!featured);
    });
  const toggle = (v: boolean) =>
    startTransition(async () => {
      setAvailable(v);
      await onToggle(v);
    });

  return (
    <Card className="group flex flex-col overflow-hidden transition-shadow hover:shadow-pop">
      <div className="relative aspect-[16/10] bg-surface-2">
        <button type="button" onClick={canEdit ? onEdit : undefined} tabIndex={canEdit ? 0 : -1} className="absolute inset-0" aria-label={canEdit ? `Edit ${item.name}` : item.name}>
          {item.imageUrl ? (
            <Image
              src={item.imageUrl}
              alt={item.name}
              fill
              sizes="(min-width:1536px) 260px, (min-width:1280px) 300px, (min-width:640px) 45vw, 100vw"
              className={cn("object-cover transition", !available && "grayscale")}
            />
          ) : (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-subtle">
              {canEdit ? <ImagePlus className="size-6" /> : <UtensilsCrossed className="size-6" />}
              {canEdit && <span className="text-xs font-medium">Add a photo</span>}
            </span>
          )}
        </button>
        {canEdit ? (
          <Tooltip content={featured ? "Featured: shown first to guests. Click to remove." : "Feature this dish"} side="top">
            <button
              type="button"
              aria-pressed={featured}
              aria-label={featured ? `Stop featuring ${item.name}` : `Feature ${item.name}`}
              onClick={feature}
              className={cn(
                "absolute right-2.5 top-2.5 flex size-8 items-center justify-center rounded-full bg-surface/95 shadow-card transition-[transform,color] hover:scale-110 active:scale-95",
                featured ? "text-accent" : "text-subtle hover:text-accent",
              )}
            >
              <Star className={cn("size-4", featured && "fill-accent")} />
            </button>
          </Tooltip>
        ) : (
          featured && (
            <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-surface/95 px-2 py-0.5 text-xs font-medium shadow-card">
              <Star className="size-3 fill-accent text-accent" /> Featured
            </span>
          )
        )}
        {!available && (
          <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-full bg-ink/80 px-2 py-0.5 text-xs font-medium text-canvas">Unavailable</span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start gap-2">
          <p className={cn("flex-1 font-semibold leading-snug", !available && "text-muted")}>{item.name}</p>
          <p className="shrink-0 font-semibold tabular-nums">{formatMoney(item.priceMinor)}</p>
        </div>
        {category && <p className="mt-0.5 text-xs text-subtle">{category}</p>}
        {item.description && <p className="mt-1.5 line-clamp-2 text-sm text-muted">{item.description}</p>}
        {item.tags.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {item.tags.map((t) => (
              <Badge key={t}>{tagLabel(t)}</Badge>
            ))}
          </div>
        )}
        {canEdit && (
          <div className="mt-auto flex items-center justify-between pt-4">
            <label className="flex cursor-pointer items-center gap-2 text-[13px] text-muted">
              <Switch checked={available} onCheckedChange={toggle} label={`${item.name} available`} />
              {available ? "Available" : "Unavailable"}
            </label>
            <Button variant="ghost" size="sm" onClick={onEdit}>
              <Pencil className="size-3.5" /> Edit
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

function CategoryDialog({
  slug,
  value,
  onClose,
  onCreated,
}: {
  slug: string;
  value: MenuCategory | "new" | null;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const editing = value && value !== "new" ? value : null;
  return (
    <Dialog open={value !== null} onOpenChange={(o) => !o && onClose()}>
      {value !== null && (
        <DialogContent
          title={editing ? `Edit ${editing.name}` : "New category"}
          description="Categories group your menu, in the order you set."
        >
          <CategoryForm key={editing?.id ?? "new"} slug={slug} editing={editing} onDone={onClose} onCreated={onCreated} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function CategoryForm({ slug, editing, onDone, onCreated }: { slug: string; editing: MenuCategory | null; onDone: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState(editing?.name ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [touched, setTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const live = categorySchema.safeParse({ name, description });
  const nameError = errors.name ?? (touched && !live.success ? live.error.issues.find((i) => i.path[0] === "name")?.message : undefined);

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (!live.success) return;
        startTransition(async () => {
          const res = await saveCategory(slug, editing?.id ?? null, { name, description });
          if (res.ok) {
            toast.success(editing ? "Category saved" : "Category added");
            if (!editing) onCreated(res.data.id);
            onDone();
          } else setErrors(res.fieldErrors ?? { name: res.error });
        });
      }}
    >
      <Field label="Name" htmlFor="cat-name" error={nameError}>
        <Input
          {...fieldAria("cat-name", nameError)}
          autoFocus
          maxLength={60}
          placeholder="e.g. Chai & Coffee"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setErrors({});
          }}
          onBlur={() => setTouched(true)}
        />
      </Field>
      <Field label="Short description" htmlFor="cat-desc" optional hint={`${description.length}/200`}>
        <Textarea
          id="cat-desc"
          maxLength={200}
          placeholder="e.g. Brewed fresh all day, with or without sugar"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      <div className="flex justify-end gap-2">
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" loading={pending}>
          {editing ? "Save" : "Add category"}
        </Button>
      </div>
    </form>
  );
}

function ItemDialog({
  slug,
  value,
  categories,
  defaultCategory,
  onClose,
}: {
  slug: string;
  value: MenuItem | "new" | null;
  categories: MenuCategory[];
  defaultCategory: string;
  onClose: () => void;
}) {
  const editing = value && value !== "new" ? value : null;
  return (
    <Dialog open={value !== null} onOpenChange={(o) => !o && onClose()}>
      {value !== null && (
        <DialogContent title={editing ? `Edit ${editing.name}` : "Add a menu item"} className="max-w-3xl">
          <ItemForm key={editing?.id ?? "new"} slug={slug} editing={editing} categories={categories} defaultCategory={defaultCategory} onDone={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function ItemForm({
  slug,
  editing,
  categories,
  defaultCategory,
  onDone,
}: {
  slug: string;
  editing: MenuItem | null;
  categories: MenuCategory[];
  defaultCategory: string;
  onDone: () => void;
}) {
  const [values, setValues] = useState({
    categoryId: editing?.categoryId ?? defaultCategory,
    name: editing?.name ?? "",
    description: editing?.description ?? "",
    price: editing ? String(editing.priceMinor / 100) : "",
    tags: (editing?.tags ?? []) as MenuTag[],
    isAvailable: editing?.isAvailable ?? true,
    isFeatured: editing?.isFeatured ?? false,
  });
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const live = itemSchema.safeParse(values);
  const liveErrors: Record<string, string> = {};
  if (!live.success) for (const i of live.error.issues) liveErrors[String(i.path[0])] ??= i.message;
  const err = (k: string) => serverErrors[k] ?? (touched[k] ? liveErrors[k] : undefined);
  const set = <K extends keyof typeof values>(k: K, v: (typeof values)[K]) => {
    setValues((s) => ({ ...s, [k]: v }));
    setServerErrors((e) => omit(e, k as string));
  };
  const blur = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));

  const currentImage = photo?.preview ?? (removePhoto ? null : editing?.imageUrl ?? null);

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    if (!MENU_IMAGE_TYPES.includes(file.type as (typeof MENU_IMAGE_TYPES)[number])) {
      toast.error("Use a JPG, PNG or WebP photo");
      return;
    }
    const resized = await resizeForUpload(file);
    if (resized.size > MENU_IMAGE_MAX_BYTES) {
      toast.error("That photo is too large. Try one under 3 MB.");
      return;
    }
    if (photo) URL.revokeObjectURL(photo.preview);
    setPhoto({ file: resized, preview: URL.createObjectURL(resized) });
    setRemovePhoto(false);
    setServerErrors((e) => omit(e, "image"));
  };

  const submit = () =>
    startTransition(async () => {
      const form = new FormData();
      form.set("data", JSON.stringify(values));
      if (photo) form.set("image", photo.file);
      if (removePhoto) form.set("removeImage", "1");
      const res = await saveItem(slug, editing?.id ?? null, form);
      if (res.ok) {
        toast.success(editing ? "Item saved" : `${values.name.trim()} added to your menu`);
        onDone();
      } else {
        setServerErrors(res.fieldErrors ?? {});
        if (!res.fieldErrors) toast.error(res.error);
      }
    });

  if (confirmDelete && editing) {
    return (
      <div className="grid gap-4">
        <Notice tone="warning">Delete {editing.name}? It disappears from your menu straight away.</Notice>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
            Keep it
          </Button>
          <Button
            variant="danger"
            loading={pending}
            onClick={() =>
              startTransition(async () => {
                const res = await deleteItem(slug, editing.id);
                if (res.ok) {
                  toast.success("Item deleted");
                  onDone();
                } else toast.error(res.error);
              })
            }
          >
            Delete item
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setTouched({ name: true, price: true, categoryId: true, description: true });
        if (live.success) submit();
      }}
    >
      <div className="grid gap-5 sm:grid-cols-[220px_minmax(0,1fr)]">
        {/* Photo */}
        <div className="grid content-start gap-2">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void pickFile(e.dataTransfer.files[0]);
            }}
            className={cn(
              "relative flex aspect-[16/9] items-center justify-center overflow-hidden rounded-lg border border-dashed transition-colors sm:aspect-square",
              dragging ? "border-brand bg-brand-soft/50" : "border-line-strong bg-canvas",
              serverErrors.image && "border-danger",
            )}
          >
            {currentImage ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, not optimisable */}
                <img src={currentImage} alt="" className="absolute inset-0 size-full object-cover" />
                <div className="absolute bottom-2 right-2 flex gap-1.5">
                  <Button type="button" size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
                    <ImagePlus className="size-3.5" /> Replace
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    aria-label="Remove photo"
                    onClick={() => {
                      if (photo) URL.revokeObjectURL(photo.preview);
                      setPhoto(null);
                      setRemovePhoto(true);
                    }}
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              </>
            ) : (
              <button type="button" onClick={() => fileRef.current?.click()} className="flex flex-col items-center gap-1.5 p-4 text-center">
                <ImagePlus className="size-6 text-subtle" />
                <span className="text-sm font-medium">Add a photo</span>
                <span className="text-xs text-muted">Drag it here or click. JPG, PNG or WebP, resized for you.</span>
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept={MENU_IMAGE_TYPES.join(",")}
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                void pickFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
          {serverErrors.image && <p className="text-[13px] text-danger">{serverErrors.image}</p>}
        </div>

        <div className="grid content-start gap-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_140px]">
            <Field label="Name" htmlFor="item-name" error={err("name")}>
              <Input
                {...fieldAria("item-name", err("name"))}
                autoFocus={!editing}
                maxLength={80}
                placeholder="e.g. Karak chai"
                value={values.name}
                onChange={(e) => set("name", e.target.value)}
                onBlur={blur("name")}
              />
            </Field>
            <Field label="Price" htmlFor="item-price" error={err("price")}>
              <NumericInput
                {...fieldAria("item-price", err("price"))}
                kind="money"
                placeholder="450"
                leading={<span className="text-xs font-medium">Rs</span>}
                value={values.price}
                onValueChange={(v) => set("price", v)}
                onBlur={blur("price")}
              />
            </Field>
          </div>

          <Field label="Category" htmlFor="item-category" error={err("categoryId")}>
            <Select
              id="item-category"
              value={values.categoryId}
              onValueChange={(v) => set("categoryId", v)}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
            />
          </Field>

          <Field label="Description" htmlFor="item-desc" optional error={err("description")} hint={`${values.description.length}/300`}>
            <Textarea
              {...fieldAria("item-desc", err("description"), true)}
              rows={2}
              maxLength={300}
              placeholder="e.g. Strong tea slow-cooked with milk, cardamom and a little sugar"
              value={values.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </Field>

          <fieldset>
            <legend className="mb-2 text-[13px] font-medium">Labels</legend>
            <div className="-mx-1 flex gap-1 overflow-x-auto px-1 py-0.5">
              {MENU_TAGS.map((t) => {
                const on = values.tags.includes(t.value);
                return (
                  <button
                    key={t.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set("tags", on ? values.tags.filter((x) => x !== t.value) : [...values.tags, t.value])}
                    className={cn(
                      "h-7 shrink-0 whitespace-nowrap rounded-md border px-2 text-xs font-medium transition-colors",
                      on ? "border-brand bg-brand-soft text-brand" : "border-line text-muted hover:border-line-strong hover:text-ink",
                    )}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>
      </div>

      <div className="divide-y divide-line rounded-lg border border-line">
        <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 text-sm">
          <span>
            <span className="block font-medium">Available</span>
            <span className="text-xs text-muted">Turn off when you can&apos;t serve it today</span>
          </span>
          <Switch checked={values.isAvailable} onCheckedChange={(v) => set("isAvailable", v)} label="Available" />
        </label>
        <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 text-sm">
          <span>
            <span className="block font-medium">Featured</span>
            <span className="text-xs text-muted">Shown first on the guest menu</span>
          </span>
          <Switch checked={values.isFeatured} onCheckedChange={(v) => set("isFeatured", v)} label="Featured" />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {editing ? (
          <Button type="button" variant="ghost" size="sm" className="text-danger" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="size-3.5" /> Delete
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <DialogClose asChild>
            <Button type="button" variant="secondary">
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" loading={pending}>
            {editing ? "Save item" : "Add to menu"}
          </Button>
        </div>
      </div>
    </form>
  );
}
