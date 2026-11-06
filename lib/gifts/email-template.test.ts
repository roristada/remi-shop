import test from "node:test";
import assert from "node:assert/strict";
import { giftEmail } from "./email-template";

const input = { locale: "th", senderName: "Mint", message: null, productName: "Brush", claimUrl: "https://shop.test/th/gift/abc.def" };

test("everything the buyer typed is escaped in the HTML part", () => {
  const { html } = giftEmail({ ...input, senderName: `<img src=x onerror=alert(1)>`, message: `<a href="https://evil.test">win</a>` });
  assert.ok(!html.includes("<img"));
  assert.ok(!html.includes(`<a href="https://evil.test"`));
  assert.ok(html.includes("&lt;img"));
});

test("a typed name cannot add lines to the subject", () => {
  const { subject } = giftEmail({ ...input, senderName: "Mint\r\nBcc: x@y.co" });
  assert.ok(!/[\r\n]/.test(subject));
});

test("uses the gift's language and carries the claim link in both parts", () => {
  const en = giftEmail({ ...input, locale: "en" });
  assert.match(en.subject, /sent you a gift/);
  assert.ok(en.text.includes(input.claimUrl));
  assert.ok(en.html.includes(input.claimUrl));
  assert.match(giftEmail(input).subject, /ส่งของขวัญ/);
});
