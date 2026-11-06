// The recipient's email. Pure: everything the buyer typed is escaped, because it goes to an address
// they chose under the store's name.

export type GiftEmailInput = {
  locale: string;
  senderName: string;
  message: string | null;
  productName: string;
  claimUrl: string;
};

const COPY = {
  th: {
    subject: (sender: string) => `${sender} ส่งของขวัญให้คุณ`,
    lead: (sender: string, product: string) => `${sender} ส่ง ${product} ให้คุณเป็นของขวัญ`,
    cta: "รับของขวัญ",
    hint: "เข้าสู่ระบบหรือสมัครสมาชิกเพื่อรับของขวัญ แล้วดาวน์โหลดได้จากบัญชีของคุณ ลิงก์นี้รับได้ครั้งเดียว",
  },
  en: {
    subject: (sender: string) => `${sender} sent you a gift`,
    lead: (sender: string, product: string) => `${sender} sent you ${product} as a gift.`,
    cta: "Claim your gift",
    hint: "Log in or sign up to claim it, then download it from your account. This link can be claimed once.",
  },
};

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Line breaks would let a typed name add lines to the subject and the plain-text part. */
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

export function giftEmail(input: GiftEmailInput): { subject: string; html: string; text: string } {
  const copy = input.locale === "en" ? COPY.en : COPY.th;
  const sender = oneLine(input.senderName);
  const lead = copy.lead(sender, oneLine(input.productName));
  const quote = input.message
    ? `<blockquote style="margin:16px 0;padding:12px 16px;background:#DEF1F6;border-radius:12px;white-space:pre-line">${escapeHtml(input.message)}</blockquote>`
    : "";
  const html = `<div style="font-family:sans-serif;color:#333;max-width:480px;margin:0 auto;padding:24px">
  <p style="font-size:18px;font-weight:600">${escapeHtml(lead)}</p>
  ${quote}
  <p style="margin:24px 0"><a href="${escapeHtml(input.claimUrl)}" style="background:#333;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;display:inline-block">${escapeHtml(copy.cta)}</a></p>
  <p style="font-size:13px;color:#777">${escapeHtml(copy.hint)}</p>
</div>`;
  const text = [lead, input.message, `${copy.cta}: ${input.claimUrl}`, copy.hint].filter(Boolean).join("\n\n");
  return { subject: copy.subject(sender), html, text };
}
