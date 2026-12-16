import { ProductDto } from '../../home/product/product.models';
import { ProductVariantDto, ProductVariantValueDto } from '../../admin/product/product.models';

/** What one cart line costs and says, given the options picked on it. */
export interface ResolvedLine {
  /** The price the server charges for one piece. */
  price: number;
  /** The text the server stores on the order line, e.g. "القياس: 28×40"; '' with no choice. */
  optionsText: string;
  /** False when a choice no longer matches the product (the server would refuse the order). */
  ok: boolean;
  /** The choices that count: real-group keys whose values exist, everything else dropped. */
  choices: Record<number, number>;
}

/** Column length of OrderItems.OptionsText on the server. */
const OPTIONS_TEXT_MAX = 500;

/**
 * A real option group has more than one value: a group with a single value (often just ".") is not a choice.
 * The public API leaves out deleted groups and values, so everything seen here is live.
 */
export function realOptionGroups(product: ProductDto): ProductVariantDto[] {
  return (product.variants ?? []).filter(g => g.id != null && liveValues(g).length > 1);
}

/**
 * The server's rule (OrderLineOptions.Resolve), so the price shown is the price charged:
 * the chosen value's price in the first real group (lowest id) that has a choice, or the product price
 * when there is no such choice or that value has no positive price.
 * `optionsText` always uses the Arabic names, English when Arabic is empty, like the server;
 * `lang` is accepted for callers that show the line, and does not change the stored text.
 */
export function resolveLine(
  product: ProductDto,
  choices: Record<number, number> | undefined,
  lang: 'ar' | 'en' = 'ar',
): ResolvedLine {
  void lang;
  const groups = product.variants ?? [];
  const real = realOptionGroups(product);
  let ok = true;
  const picked: { group: ProductVariantDto; value: ProductVariantValueDto }[] = [];

  for (const [key, valueId] of Object.entries(choices ?? {})) {
    const groupId = Number(key);
    const group = groups.find(g => g.id === groupId);
    if (!group) {
      // Not a group of this product: harmless when there is nothing to choose, wrong otherwise.
      if (real.length) ok = false;
      continue;
    }
    if (!real.includes(group)) continue;
    const value = liveValues(group).find(v => v.id === valueId);
    if (!value) {
      ok = false;
      continue;
    }
    picked.push({ group, value });
  }

  picked.sort((a, b) => a.group.id! - b.group.id!);
  const optionPrice = picked.length ? Number(picked[0].value.price) : 0;
  return {
    price: optionPrice > 0 ? optionPrice : product.newPrice,
    optionsText: picked
      .map(p => `${prefer(p.group.nameAr, p.group.name)}: ${prefer(p.value.valueAr, p.value.value)}`)
      .join(' · ')
      .slice(0, OPTIONS_TEXT_MAX),
    ok,
    choices: Object.fromEntries(picked.map(p => [p.group.id!, p.value.id!])),
  };
}

function liveValues(group: ProductVariantDto): ProductVariantValueDto[] {
  return (group.values ?? []).filter(v => v.id != null);
}

function prefer(arabic: string | null | undefined, english: string | null | undefined): string {
  return arabic?.trim() ? arabic : (english ?? '');
}
