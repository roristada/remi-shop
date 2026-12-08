// The giveaway winner's email ("you won" or a reminder). Pure. Customers have no stored language,
// so it is written in Thai with English below. Every value is escaped: titles and prize names are
// admin-typed text going out under the store's name.

import { escapeHtml } from "@/lib/gifts/email-template";
import { formatBangkokDateTime } from "@/lib/datetime";

export type WinnerEmailKind = "WON" | "REMINDER";

export type WinnerEmailInput = {
  kind: WinnerEmailKind;
  giveawayTitleTH: string;
  giveawayTitleEN: string;
  prizeNameTH: string;
  prizeNameEN: string;
  claimDeadline: Date;
  /** Absolute links to the giveaway page, where the winner presses "claim". */
  urlTH: string;
  urlEN: string;
};

/** Line breaks would let a title add lines to the subject and the plain-text part. */
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

function copy(input: WinnerEmailInput) {
  const deadlineTH = formatBangkokDateTime(input.claimDeadline);
  const deadlineEN = formatBangkokDateTime(input.claimDeadline, "en-GB");
  const titleTH = oneLine(input.giveawayTitleTH);
  const titleEN = oneLine(input.giveawayTitleEN) || titleTH;
  const prizeTH = oneLine(input.prizeNameTH);
  const prizeEN = oneLine(input.prizeNameEN) || prizeTH;
  const won = input.kind === "WON";
  return {
    subject: won
      ? `ยินดีด้วย! คุณได้รับรางวัลจาก ${titleTH} · You won a prize`
      : `อย่าลืมกดรับรางวัลจาก ${titleTH} · Don't forget to claim your prize`,
    th: {
      lead: won ? `ยินดีด้วย! คุณเป็นผู้โชคดีในกิจกรรม ${titleTH}` : `คุณยังไม่ได้กดรับรางวัลจากกิจกรรม ${titleTH}`,
      prize: `รางวัลของคุณ: ${prizeTH}`,
      deadline: `กดรับรางวัลภายใน ${deadlineTH} (เวลาไทย) ถ้าเลยเวลานี้ รางวัลจะถูกสุ่มให้คนอื่น`,
      cta: "กดรับรางวัล",
      hint: "เข้าสู่ระบบด้วยบัญชีที่ใช้ลงทะเบียนกิจกรรม แล้วกดรับรางวัลที่หน้ากิจกรรม จากนั้นดาวน์โหลดได้จากบัญชีของคุณ",
    },
    en: {
      lead: won ? `Congratulations! You're a winner in ${titleEN}.` : `You haven't claimed your prize from ${titleEN} yet.`,
      prize: `Your prize: ${prizeEN}`,
      deadline: `Claim it by ${deadlineEN} (Bangkok time). After that, the prize goes to someone else.`,
      cta: "Claim your prize",
      hint: "Log in with the account you entered with, claim the prize on the giveaway page, then download it from your account.",
    },
  };
}

type Block = ReturnType<typeof copy>["th"];

function htmlBlock(c: Block, url: string, primary: boolean): string {
  const button = primary
    ? `<a href="${escapeHtml(url)}" style="background:#333;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;display:inline-block">${escapeHtml(c.cta)}</a>`
    : `<a href="${escapeHtml(url)}" style="color:#333">${escapeHtml(c.cta)}</a>`;
  return `<p style="font-size:${primary ? 18 : 15}px;font-weight:600">${escapeHtml(c.lead)}</p>
  <p style="margin:12px 0;padding:12px 16px;background:#DEF1F6;border-radius:12px">${escapeHtml(c.prize)}</p>
  <p>${escapeHtml(c.deadline)}</p>
  <p style="margin:20px 0">${button}</p>
  <p style="font-size:13px;color:#777">${escapeHtml(c.hint)}</p>`;
}

export function winnerEmail(input: WinnerEmailInput): { subject: string; html: string; text: string } {
  const c = copy(input);
  const html = `<div style="font-family:sans-serif;color:#333;max-width:480px;margin:0 auto;padding:24px">
  ${htmlBlock(c.th, input.urlTH, true)}
  <hr style="border:none;border-top:1px solid #eee;margin:24px 0">
  ${htmlBlock(c.en, input.urlEN, false)}
</div>`;
  const text = [
    c.th.lead,
    c.th.prize,
    c.th.deadline,
    `${c.th.cta}: ${input.urlTH}`,
    c.th.hint,
    "---",
    c.en.lead,
    c.en.prize,
    c.en.deadline,
    `${c.en.cta}: ${input.urlEN}`,
    c.en.hint,
  ].join("\n\n");
  return { subject: c.subject, html, text };
}
