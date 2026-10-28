"use server";

import { requireAdmin } from "@/lib/auth/guards";
import { prisma } from "@/lib/prisma/client";
import { isForeignKeyViolation, isNotFound } from "@/lib/prisma/errors";
import { fail, formString, invalid, ok, type ActionResult } from "@/lib/actions/result";
import { idSchema, parseIdList } from "@/lib/validation/product";
import { homeSectionSchema } from "@/lib/validation/home-section";
import { revalidateCatalog } from "@/lib/products/revalidate";

function writeError(error: unknown, context: string): ActionResult {
  if (isNotFound(error)) return fail("ไม่พบส่วนนี้ กรุณาโหลดหน้าใหม่");
  if (isForeignKeyViolation(error)) return fail("ไม่พบสินค้าบางรายการ กรุณาโหลดหน้าใหม่");
  console.error(`[home-sections] ${context} failed`, { message: (error as Error).message });
  return fail("บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
}

export async function saveHomeSection(
  sectionId: string | null,
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  if (sectionId !== null && !idSchema.safeParse(sectionId).success) return fail("ไม่พบส่วนนี้");
  const parsed = homeSectionSchema.safeParse({
    titleTH: formString(formData, "titleTH"),
    titleEN: formString(formData, "titleEN"),
    subtitleTH: formString(formData, "subtitleTH"),
    subtitleEN: formString(formData, "subtitleEN"),
    startAt: formString(formData, "startAt"),
    endAt: formString(formData, "endAt"),
    isActive: formData.get("isActive") === "on",
  });
  if (!parsed.success) return invalid(parsed.error);

  try {
    if (sectionId) {
      await prisma.homeSection.update({ where: { id: sectionId }, data: parsed.data });
    } else {
      // New sections go to the end of the list.
      const last = await prisma.homeSection.aggregate({ _max: { sortOrder: true } });
      await prisma.homeSection.create({ data: { ...parsed.data, sortOrder: (last._max.sortOrder ?? -1) + 1 } });
    }
  } catch (error) {
    return writeError(error, sectionId ? "update" : "create");
  }

  revalidateCatalog();
  return ok(undefined, sectionId ? "บันทึกแล้ว" : "เพิ่มส่วนแสดงสินค้าแล้ว");
}

/** The products themselves are untouched; only their places in this section go. */
export async function deleteHomeSection(sectionId: string): Promise<ActionResult> {
  await requireAdmin();
  if (!idSchema.safeParse(sectionId).success) return fail("ไม่พบส่วนนี้");

  try {
    await prisma.homeSection.delete({ where: { id: sectionId } });
  } catch (error) {
    return writeError(error, "delete");
  }

  console.info("[home-sections] deleted", { sectionId });
  revalidateCatalog();
  return ok(undefined, "ลบส่วนแสดงสินค้าแล้ว");
}

export async function reorderHomeSections(orderedIds: string[]): Promise<ActionResult> {
  await requireAdmin();
  const ids = parseIdList(orderedIds);
  if (!ids) return fail("คำขอไม่ถูกต้อง");

  const current = await prisma.homeSection.findMany({ select: { id: true } });
  const known = new Set(current.map((s) => s.id));
  if (current.length !== ids.length || !ids.every((id) => known.has(id))) {
    return fail("รายการเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่");
  }

  await prisma.$transaction(ids.map((id, sortOrder) => prisma.homeSection.update({ where: { id }, data: { sortOrder } })));

  revalidateCatalog();
  return ok(undefined, "บันทึกลำดับแล้ว");
}

/** Appends products to the end of the section; ones already in it are skipped. */
export async function addProductsToHomeSection(sectionId: string, productIds: string[]): Promise<ActionResult> {
  await requireAdmin();
  const ids = parseIdList(productIds);
  if (!idSchema.safeParse(sectionId).success || !ids) return fail("คำขอไม่ถูกต้อง");

  try {
    await prisma.$transaction(async (tx) => {
      const last = await tx.homeSectionItem.aggregate({ where: { sectionId }, _max: { sortOrder: true } });
      const start = (last._max.sortOrder ?? -1) + 1;
      await tx.homeSectionItem.createMany({
        data: ids.map((productId, i) => ({ sectionId, productId, sortOrder: start + i })),
        skipDuplicates: true,
      });
    });
  } catch (error) {
    return writeError(error, "add products");
  }

  revalidateCatalog();
  return ok(undefined, ids.length === 1 ? "เพิ่มสินค้าแล้ว" : `เพิ่มสินค้า ${ids.length} รายการแล้ว`);
}

export async function removeProductFromHomeSection(sectionId: string, productId: string): Promise<ActionResult> {
  await requireAdmin();
  if (!idSchema.safeParse(sectionId).success || !idSchema.safeParse(productId).success) return fail("คำขอไม่ถูกต้อง");

  await prisma.homeSectionItem.deleteMany({ where: { sectionId, productId } });

  revalidateCatalog();
  return ok(undefined, "นำสินค้าออกแล้ว");
}

export async function reorderHomeSectionProducts(sectionId: string, orderedIds: string[]): Promise<ActionResult> {
  await requireAdmin();
  const ids = parseIdList(orderedIds);
  if (!idSchema.safeParse(sectionId).success || !ids) return fail("คำขอไม่ถูกต้อง");

  const current = await prisma.homeSectionItem.findMany({ where: { sectionId }, select: { productId: true } });
  const known = new Set(current.map((i) => i.productId));
  if (current.length !== ids.length || !ids.every((id) => known.has(id))) {
    return fail("รายการสินค้าเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่");
  }

  await prisma.$transaction(
    ids.map((productId, sortOrder) =>
      prisma.homeSectionItem.updateMany({ where: { sectionId, productId }, data: { sortOrder } }),
    ),
  );

  revalidateCatalog();
  return ok(undefined, "บันทึกลำดับสินค้าแล้ว");
}
