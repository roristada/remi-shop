import { fromHundredths, toHundredths } from "@/lib/pricing/calculate";

type Money = Parameters<typeof toHundredths>[0];

/** A gift recipient's line: worth what the product cost when bought, all of it discounted. */
export function deliveryLinePrice(unitPrice: Money) {
  const value = fromHundredths(toHundredths(unitPrice));
  return { unitPrice: value, discount: value, finalPrice: "0.00" };
}
