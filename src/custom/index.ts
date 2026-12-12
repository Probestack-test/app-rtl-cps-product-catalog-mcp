import price_with_tax from './price_with_tax.js';

export const customHandlers: Record<string, (args: Record<string, unknown>) => Promise<unknown>> = {
  price_with_tax,
};
