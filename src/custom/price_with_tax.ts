type Arguments = { price?: unknown; taxPercent?: unknown };

/** Adds sales tax to a price and rounds to cents. */
export default async function handler(args: Arguments) {
  const price = Number(args.price);
  const taxPercent = Number(args.taxPercent ?? 18);
  if (!Number.isFinite(price) || !Number.isFinite(taxPercent)) throw new Error('price and taxPercent must be numbers');
  const tax = Math.round(price * taxPercent) / 100;
  return { price, taxPercent, tax, total: Math.round((price + tax) * 100) / 100 };
}
