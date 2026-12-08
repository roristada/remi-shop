import test from "node:test";
import assert from "node:assert/strict";
import { winnerEmail, type WinnerEmailInput } from "./email-template";

const input: WinnerEmailInput = {
  kind: "WON",
  giveawayTitleTH: "แจกคริสต์มาส",
  giveawayTitleEN: "Christmas giveaway",
  prizeNameTH: "แปรงหิมะ",
  prizeNameEN: "Snow brush",
  claimDeadline: new Date("2026-12-20T10:00:00+07:00"),
  urlTH: "https://shop.test/th/giveaways/xmas",
  urlEN: "https://shop.test/en/giveaways/xmas",
};

test("admin-typed titles and prize names are escaped in the HTML part", () => {
  const { html } = winnerEmail({ ...input, giveawayTitleTH: `<img src=x onerror=alert(1)>`, prizeNameEN: `<script>x</script>` });
  assert.ok(!html.includes("<img"));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;img"));
});

test("a title cannot add lines to the subject", () => {
  const { subject } = winnerEmail({ ...input, giveawayTitleTH: "Xmas\r\nBcc: x@y.co" });
  assert.ok(!/[\r\n]/.test(subject));
});

test("both languages, both links and the Bangkok deadline are in both parts", () => {
  const { html, text } = winnerEmail(input);
  for (const part of [html, text]) {
    assert.ok(part.includes(input.urlTH));
    assert.ok(part.includes(input.urlEN));
    assert.ok(part.includes("แปรงหิมะ"));
    assert.ok(part.includes("Snow brush"));
    assert.ok(part.includes("10:00"));
  }
});

test("the reminder reads as a reminder", () => {
  assert.match(winnerEmail(input).subject, /ยินดีด้วย/);
  const reminder = winnerEmail({ ...input, kind: "REMINDER" });
  assert.match(reminder.subject, /อย่าลืม/);
  assert.match(reminder.text, /haven't claimed/);
});
