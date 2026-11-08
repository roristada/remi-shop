/**
 * The "closed for maintenance" page, served straight from the proxy with no database, Supabase or
 * layout involved, so it works exactly when those are down. Thai first, English below.
 */

const TIMEZONE = "Asia/Bangkok";

/** Parses MAINTENANCE_REOPEN_AT ("2026-11-13" or a full ISO time); null when unset or invalid. */
export function parseReopenAt(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00+07:00` : value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDay(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: TIMEZONE }).format(date);
}

/** Reopening lines; once the expected day has passed, "soon" instead of a date in the past. */
export function reopenText(reopenAt: Date | null, now: Date): { th: string; en: string } {
  if (!reopenAt || reopenAt.getTime() + 24 * 60 * 60 * 1000 <= now.getTime()) {
    return { th: "ร้านจะกลับมาเปิดให้บริการเร็วๆ นี้", en: "We'll be back very soon." };
  }
  return {
    th: `คาดว่าจะกลับมาเปิดประมาณวันที่ ${formatDay(reopenAt, "th-TH-u-ca-gregory")}`,
    en: `We expect to reopen around ${formatDay(reopenAt, "en-GB")}.`,
  };
}

export function maintenanceHtml(reopenAt: Date | null, now: Date = new Date()): string {
  const reopen = reopenText(reopenAt, now);
  return `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>ปิดปรับปรุงชั่วคราว · Temporarily closed</title>
<style>
  :root { --bg: #FEFEFF; --text: #333333; --muted: #777777; --pink: #F5BFD4; --sky: #DEF1F6; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px 16px;
    background: radial-gradient(circle at 15% 10%, var(--sky), transparent 45%),
                radial-gradient(circle at 85% 90%, #fbe3ec, transparent 45%), var(--bg);
    color: var(--text); font-family: "Noto Sans Thai", "Segoe UI", system-ui, sans-serif; line-height: 1.6; }
  main { width: 100%; max-width: 460px; background: #fff; border-radius: 24px; padding: 40px 28px;
    text-align: center; box-shadow: 0 12px 40px rgba(51, 51, 51, 0.08); }
  img { width: 64px; height: 64px; }
  h1 { font-size: 1.5rem; margin: 16px 0 8px; }
  p { margin: 0 0 12px; color: var(--muted); }
  .when { display: inline-block; margin: 8px 0 4px; padding: 10px 16px; border-radius: 14px;
    background: var(--sky); color: var(--text); font-weight: 600; }
  hr { border: 0; border-top: 1px solid #eee; margin: 24px 0; }
  .en h2 { font-size: 1.05rem; margin: 0 0 6px; color: var(--text); }
  .en p { font-size: 0.9rem; }
</style>
</head>
<body>
<main>
  <img src="/brand/remi-mark.png" alt="" width="64" height="64">
  <h1>ปิดปรับปรุงชั่วคราว</h1>
  <p>ขออภัยในความไม่สะดวก ตอนนี้ร้านกำลังปรับปรุงระบบ จึงยังเข้าสู่ระบบและสั่งซื้อไม่ได้</p>
  <p class="when">${reopen.th}</p>
  <p>ไฟล์และคำสั่งซื้อของทุกคนยังอยู่ครบ ไม่ต้องกังวลนะคะ</p>
  <hr>
  <div class="en" lang="en">
    <h2>Temporarily closed for maintenance</h2>
    <p>Sign-in and checkout are unavailable for now. ${reopen.en} Your purchases and files are safe.</p>
  </div>
</main>
</body>
</html>`;
}
