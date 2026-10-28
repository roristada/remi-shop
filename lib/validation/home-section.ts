import { z } from "zod";
import { optionalDateTime } from "@/lib/validation/product";

export const HOME_SECTION_TITLE_MAX = 80;
export const HOME_SECTION_SUBTITLE_MAX = 160;

const title = z
  .string()
  .trim()
  .min(1, "กรุณากรอกหัวข้อ")
  .max(HOME_SECTION_TITLE_MAX, `ไม่เกิน ${HOME_SECTION_TITLE_MAX} ตัวอักษร`);

const subtitle = z
  .string()
  .trim()
  .max(HOME_SECTION_SUBTITLE_MAX, `ไม่เกิน ${HOME_SECTION_SUBTITLE_MAX} ตัวอักษร`)
  .transform((v) => (v === "" ? null : v));

export const homeSectionSchema = z
  .object({
    titleTH: title,
    titleEN: title,
    subtitleTH: subtitle,
    subtitleEN: subtitle,
    startAt: optionalDateTime,
    endAt: optionalDateTime,
    isActive: z.boolean(),
  })
  .superRefine((d, ctx) => {
    if (d.startAt && d.endAt && d.endAt <= d.startAt) {
      ctx.addIssue({ code: "custom", path: ["endAt"], message: "เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่ม" });
    }
  });

export type HomeSectionInput = z.infer<typeof homeSectionSchema>;
