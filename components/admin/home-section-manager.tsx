"use client";

import { useId, useMemo, useState, useTransition, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { closestCenter, DndContext, type DragEndEvent } from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, ImageOff, LayoutList, Loader2, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { PreviewImage } from "@/components/shared/preview-image";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { DateTimeInput } from "@/components/admin/date-time-input";
import { runWithToast, TextInput } from "@/components/admin/form-controls";
import { ProductStatusBadge } from "@/components/admin/product-status-badge";
import { DND_A11Y, useLocalOrder, useSortSensors } from "@/components/admin/sortable";
import {
  addProductsToHomeSection,
  deleteHomeSection,
  removeProductFromHomeSection,
  reorderHomeSectionProducts,
  reorderHomeSections,
  saveHomeSection,
} from "@/lib/home-sections/actions";
import type { ActionResult } from "@/lib/actions/result";
import type { ProductStatus } from "@/lib/products/status";
import { cn } from "@/lib/utils";

export type ManagedSectionProduct = {
  id: string;
  name: string;
  price: string;
  status: ProductStatus;
  imageUrl: string | null;
};

/** Where the section stands right now (server time). */
export type SectionState = "LIVE" | "SCHEDULED" | "ENDED" | "OFF";

export type ManagedHomeSection = {
  id: string;
  titleTH: string;
  titleEN: string;
  subtitleTH: string | null;
  subtitleEN: string | null;
  /** Bangkok wall-clock "YYYY-MM-DDTHH:mm", or "" when open-ended. */
  startAt: string;
  endAt: string;
  /** Human-readable window, e.g. "20 ต.ค. – 31 ต.ค.". */
  windowLabel: string;
  isActive: boolean;
  state: SectionState;
  products: ManagedSectionProduct[];
};

const STATE_BADGE: Record<SectionState, { label: string; className: string }> = {
  LIVE: { label: "กำลังแสดง", className: "bg-emerald-100 text-emerald-800" },
  SCHEDULED: { label: "ตั้งเวลาไว้", className: "bg-sky-100 text-sky-800" },
  ENDED: { label: "หมดเวลาแล้ว", className: "bg-muted text-muted-foreground" },
  OFF: { label: "ปิดอยู่", className: "bg-muted text-muted-foreground" },
};

export function HomeSectionManager({
  sections,
  allProducts,
}: {
  sections: ManagedHomeSection[];
  allProducts: ManagedSectionProduct[];
}) {
  const router = useRouter();
  const [items, setItems] = useLocalOrder(sections);
  const [pending, startTransition] = useTransition();
  const sensors = useSortSensors();
  const dndId = useId();

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const previous = items;
    const next = arrayMove(
      items,
      items.findIndex((s) => s.id === active.id),
      items.findIndex((s) => s.id === over.id),
    );
    setItems(next);
    startTransition(async () => {
      if (!(await runWithToast(() => reorderHomeSections(next.map((s) => s.id))))) setItems(previous);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <SectionDialog
          title="เพิ่มส่วนแสดงสินค้า"
          trigger={
            <Button className="h-10 rounded-full px-5">
              <Plus aria-hidden /> เพิ่มส่วนแสดงสินค้า
            </Button>
          }
        />
        <p className="text-xs text-muted-foreground">
          ลาก <GripVertical className="inline size-3" aria-hidden /> เพื่อเรียงลำดับ · สินค้าหนึ่งชิ้นอยู่ได้หลายส่วน ·
          หน้าแรกแสดงสูงสุด 8 ชิ้นต่อส่วน
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-12 text-center text-sm text-muted-foreground">
          <LayoutList className="mx-auto mb-3 size-6" aria-hidden />
          ยังไม่มีส่วนแสดงสินค้า — สร้างส่วน เช่น “ฮาโลวีน” แล้วเลือกสินค้า จะแสดงในหน้าแรกเหนือแถวสินค้าอื่น
        </div>
      ) : (
        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
          accessibility={DND_A11Y}
        >
          <SortableContext items={items.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            <ol className="space-y-5">
              {items.map((s) => (
                <SortableSection key={s.id} section={s} allProducts={allProducts} disabled={pending} />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}

function SortableSection({
  section,
  allProducts,
  disabled,
}: {
  section: ManagedHomeSection;
  allProducts: ManagedSectionProduct[];
  disabled: boolean;
}) {
  const router = useRouter();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: section.id,
    disabled,
  });
  const badge = STATE_BADGE[section.state];

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "rounded-3xl border bg-card p-4 shadow-soft sm:p-6",
        section.state !== "LIVE" && "bg-muted/40",
        isDragging && "relative z-10 opacity-90 shadow-lg ring-2 ring-primary",
      )}
    >
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          ref={setActivatorNodeRef}
          type="button"
          aria-label={`ลากเพื่อย้าย ${section.titleTH}`}
          className="grid size-9 cursor-grab touch-none place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/80 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50"
          disabled={disabled}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
            <span className="truncate">{section.titleTH}</span>
            <Badge className={badge.className}>{badge.label}</Badge>
          </h2>
          <p className="text-xs text-muted-foreground">
            {section.titleEN} · {section.windowLabel} · {section.products.length} รายการ
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <AddProductsDialog section={section} allProducts={allProducts} />
          <SectionDialog
            title={`แก้ไข ${section.titleTH}`}
            section={section}
            trigger={
              <Button size="sm" variant="outline" className="rounded-full">
                <Pencil aria-hidden /> แก้ไข
              </Button>
            }
          />
          <ConfirmDialog
            trigger={
              <Button size="icon-sm" variant="ghost" aria-label={`ลบ ${section.titleTH}`}>
                <Trash2 />
              </Button>
            }
            title={`ลบ ${section.titleTH}?`}
            description={<p>ลบถาวร กู้คืนไม่ได้ ตัวสินค้าจะไม่ถูกลบ</p>}
            confirmLabel="ลบ"
            destructive
            onConfirm={async () => {
              const done = await runWithToast(() => deleteHomeSection(section.id));
              if (done) router.refresh();
              return done;
            }}
          />
        </div>
      </div>
      <SectionProducts section={section} />
    </li>
  );
}

/** The section's own product grid, sortable within the section. */
function SectionProducts({ section }: { section: ManagedHomeSection }) {
  const router = useRouter();
  const [products, setProducts] = useLocalOrder(section.products);
  const [pending, startTransition] = useTransition();
  const sensors = useSortSensors();
  const dndId = useId();

  function save(previous: ManagedSectionProduct[], action: () => Promise<boolean>) {
    startTransition(async () => {
      if (!(await action())) setProducts(previous);
      router.refresh();
    });
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const previous = products;
    const next = arrayMove(
      products,
      products.findIndex((p) => p.id === active.id),
      products.findIndex((p) => p.id === over.id),
    );
    setProducts(next);
    save(previous, () =>
      runWithToast(() =>
        reorderHomeSectionProducts(
          section.id,
          next.map((p) => p.id),
        ),
      ),
    );
  }

  function remove(productId: string) {
    const previous = products;
    setProducts(products.filter((p) => p.id !== productId));
    save(previous, () => runWithToast(() => removeProductFromHomeSection(section.id, productId)));
  }

  if (products.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
        ยังไม่มีสินค้า — กด “เพิ่มสินค้า” · ส่วนที่ไม่มีสินค้าจะไม่แสดงในหน้าแรก
      </p>
    );
  }

  return (
    <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} accessibility={DND_A11Y}>
      <SortableContext items={products.map((p) => p.id)} strategy={rectSortingStrategy}>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {products.map((p) => (
            <SortableProduct key={p.id} product={p} disabled={pending} onRemove={() => remove(p.id)} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function SortableProduct({
  product,
  disabled,
  onRemove,
}: {
  product: ManagedSectionProduct;
  disabled: boolean;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: product.id,
    disabled,
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(isDragging && "relative z-10 opacity-60")}
    >
      <div className="flex h-full flex-col overflow-hidden rounded-2xl border bg-background">
        <div className="relative aspect-square bg-muted">
          {product.imageUrl ? (
            <PreviewImage
              src={product.imageUrl}
              alt=""
              fill
              sizes="(min-width: 1024px) 200px, (min-width: 640px) 33vw, 50vw"
              className="pointer-events-none object-cover select-none"
              draggable={false}
            />
          ) : (
            <ImageOff className="absolute inset-0 m-auto size-5 text-muted-foreground" aria-hidden />
          )}
          <ProductStatusBadge status={product.status} className="absolute top-2 left-2 bg-background shadow-soft" />
          <button
            ref={setActivatorNodeRef}
            type="button"
            aria-label={`ลากเพื่อย้าย ${product.name}`}
            className="absolute top-2 right-2 grid size-9 cursor-grab touch-none place-items-center rounded-full bg-background/90 shadow-soft outline-none focus-visible:ring-3 focus-visible:ring-ring/80 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50"
            disabled={disabled}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="size-4" aria-hidden />
          </button>
        </div>
        <div className="flex flex-1 items-start gap-1 p-2.5">
          <div className="min-w-0 flex-1">
            <Link href={`/admin/products/${product.id}`} className="line-clamp-2 text-sm font-medium hover:underline">
              {product.name}
            </Link>
            <p className="text-xs text-muted-foreground tabular-nums">{product.price}</p>
          </div>
          <Button
            size="icon-sm"
            variant="ghost"
            className="shrink-0"
            aria-label={`นำ ${product.name} ออกจากส่วนนี้`}
            disabled={disabled}
            onClick={onRemove}
          >
            <X />
          </Button>
        </div>
      </div>
    </li>
  );
}

function AddProductsDialog({
  section,
  allProducts,
}: {
  section: ManagedHomeSection;
  allProducts: ManagedSectionProduct[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();

  const candidates = useMemo(() => {
    const inSection = new Set(section.products.map((p) => p.id));
    const q = query.trim().toLowerCase();
    return allProducts.filter((p) => !inSection.has(p.id) && (!q || p.name.toLowerCase().includes(q)));
  }, [allProducts, section.products, query]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function onSubmit() {
    startTransition(async () => {
      const done = await runWithToast(() => addProductsToHomeSection(section.id, [...selected]));
      if (!done) return;
      setOpen(false);
      setSelected(new Set());
      setQuery("");
      router.refresh();
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (pending) return;
        setOpen(v);
        if (!v) setSelected(new Set());
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" className="rounded-full">
          <Plus aria-hidden /> เพิ่มสินค้า
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>เพิ่มสินค้าเข้า {section.titleTH}</DialogTitle>
          <DialogDescription>
            ต่อท้ายลำดับเดิม · สินค้าที่ยังไม่เผยแพร่หรือหมดช่วงขายแล้วจะไม่แสดงในหน้าแรก
          </DialogDescription>
        </DialogHeader>
        <label className="relative block">
          <span className="sr-only">ค้นหาสินค้า</span>
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาชื่อสินค้า"
            className="h-10 rounded-xl pl-9"
          />
        </label>
        {candidates.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">ไม่พบสินค้าที่เพิ่มได้</p>
        ) : (
          <ul className="-mx-2 max-h-80 space-y-1 overflow-y-auto px-2">
            {candidates.map((p) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl p-2 hover:bg-muted has-[:checked]:bg-secondary/60">
                  <input
                    type="checkbox"
                    checked={selected.has(p.id)}
                    onChange={() => toggle(p.id)}
                    className="size-4 accent-brand-strong"
                  />
                  <span className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-muted">
                    {p.imageUrl && <PreviewImage src={p.imageUrl} alt="" fill sizes="40px" className="object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="block text-xs text-muted-foreground tabular-nums">{p.price}</span>
                  </span>
                  <ProductStatusBadge status={p.status} className="shrink-0" />
                </label>
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <Button onClick={onSubmit} disabled={pending || selected.size === 0} aria-busy={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            เพิ่ม {selected.size > 0 ? `${selected.size} รายการ` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SectionDialog({ title, trigger, section }: { title: string; trigger: ReactNode; section?: ManagedHomeSection }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();
  const err = (name: string) => (state && !state.ok ? state.fieldErrors?.[name] : undefined);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await saveHomeSection(section?.id ?? null, state, formData);
      if (!result.ok) {
        setState(result);
        return;
      }
      setOpen(false);
      setState(null);
      await runWithToast(async () => result);
      router.refresh();
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (pending) return;
        setOpen(v);
        if (!v) setState(null);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            แสดงเป็นแถวสินค้าในหน้าแรก เหนือ “สินค้าลดราคา” และ “สินค้าที่กำลังมา” ภายในช่วงเวลาที่ตั้งไว้ (เวลาไทย)
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {state && !state.ok && !state.fieldErrors && (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput
              label="หัวข้อ (ไทย)"
              name="titleTH"
              defaultValue={section?.titleTH}
              maxLength={80}
              required
              error={err("titleTH")}
            />
            <TextInput
              label="หัวข้อ (English)"
              name="titleEN"
              defaultValue={section?.titleEN}
              maxLength={80}
              required
              error={err("titleEN")}
            />
            <TextInput
              label="คำอธิบาย (ไทย)"
              name="subtitleTH"
              defaultValue={section?.subtitleTH ?? ""}
              maxLength={160}
              error={err("subtitleTH")}
            />
            <TextInput
              label="คำอธิบาย (English)"
              name="subtitleEN"
              defaultValue={section?.subtitleEN ?? ""}
              maxLength={160}
              error={err("subtitleEN")}
            />
            <DateTimeInput
              label="เริ่มแสดง"
              name="startAt"
              defaultValue={section?.startAt}
              error={err("startAt")}
              hint="เว้นว่าง = แสดงทันที"
            />
            <DateTimeInput
              label="สิ้นสุด"
              name="endAt"
              defaultValue={section?.endAt}
              defaultTime="23:59"
              error={err("endAt")}
              hint="เว้นว่าง = ไม่มีกำหนด"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={section?.isActive ?? true}
              className="size-4 accent-brand-strong"
            />
            เปิดใช้งาน
          </label>
          <DialogFooter>
            <Button type="submit" disabled={pending} aria-busy={pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              บันทึก
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
