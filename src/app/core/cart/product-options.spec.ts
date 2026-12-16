import { ProductDto } from '../../home/product/product.models';
import { ProductVariantDto } from '../../admin/product/product.models';
import { realOptionGroups, resolveLine } from './product-options';

/** The same rule as the server (OrderLineOptions): these cases mirror its pure tests. */
describe('product options rule', () => {
  function product(newPrice: number, variants: ProductVariantDto[] = []): ProductDto {
    return { id: 7, title: 'Bag', titleAr: 'كيس', newPrice, oldPrice: 0, variants } as unknown as ProductDto;
  }

  const size = (): ProductVariantDto => ({ id: 62, name: 'Size', nameAr: 'القياس', values: [
    { id: 78, value: '20x30', valueAr: '20×30', price: 0.25 },
    { id: 79, value: '28x40', valueAr: '28×40', price: 3.75 },
  ] });
  const single = (): ProductVariantDto => ({ id: 3, name: 'Package', nameAr: 'سعر الكرتون', values: [
    { id: 4, value: '.', valueAr: '.', price: 13 },
  ] });

  it('uses the product price with no option groups', () => {
    expect(resolveLine(product(1.25), undefined)).toEqual({ price: 1.25, optionsText: '', ok: true, choices: {} });
    expect(resolveLine(product(1.25), {})).toEqual({ price: 1.25, optionsText: '', ok: true, choices: {} });
  });

  it('ignores a single-value group and its key', () => {
    const p = product(6.75, [single()]);
    expect(realOptionGroups(p)).toEqual([]);
    expect(resolveLine(p, { 3: 4 })).toEqual({ price: 6.75, optionsText: '', ok: true, choices: {} });
  });

  it('a real group choice sets the price and the Arabic text', () => {
    const p = product(1.25, [single(), size()]);
    expect(realOptionGroups(p).map(g => g.id)).toEqual([62]);
    expect(resolveLine(p, { 62: 79 })).toEqual({ price: 3.75, optionsText: 'القياس: 28×40', ok: true, choices: { 62: 79 } });
  });

  it('two real groups use the first group price, text in group order', () => {
    const p = product(1, [
      { id: 9, name: 'Color', nameAr: 'اللون', values: [
        { id: 90, value: 'Red', valueAr: 'احمر', price: 7 },
        { id: 91, value: 'Black', valueAr: 'اسود', price: 8 },
      ] },
      { id: 5, name: 'Size', nameAr: 'القياس', values: [
        { id: 50, value: 'Small', valueAr: 'صغير', price: 2 },
        { id: 51, value: 'Large', valueAr: 'كبير', price: 3 },
      ] },
    ]);
    const line = resolveLine(p, { 9: 90, 5: 50 });
    expect(line.price).toBe(2);
    expect(line.optionsText).toBe('القياس: صغير · اللون: احمر');
    expect(line.ok).toBeTrue();
  });

  it('a value that is not in its real group is not ok', () => {
    const p = product(1.25, [size()]);
    expect(resolveLine(p, { 62: 999 }).ok).toBeFalse();
  });

  it('an option price of zero or less falls back to the product price', () => {
    const p = product(4.5, [{ id: 5, name: 'Size', nameAr: 'القياس', values: [
      { id: 50, value: 'Small', valueAr: 'صغير', price: 0 },
      { id: 51, value: 'Large', valueAr: 'كبير', price: -1 },
    ] }]);
    expect(resolveLine(p, { 5: 50 })).toEqual({ price: 4.5, optionsText: 'القياس: صغير', ok: true, choices: { 5: 50 } });
    expect(resolveLine(p, { 5: 51 }).price).toBe(4.5);
  });

  it('drops an unknown group key when the product has no real group', () => {
    expect(resolveLine(product(6.75, [single()]), { 999: 1 })).toEqual({ price: 6.75, optionsText: '', ok: true, choices: {} });
    expect(resolveLine(product(1.25), { 999: 1 })).toEqual({ price: 1.25, optionsText: '', ok: true, choices: {} });
  });

  it('an unknown group key is not ok when the product has a real group', () => {
    expect(resolveLine(product(1.25, [size()]), { 999: 1 }).ok).toBeFalse();
    expect(resolveLine(product(1.25, [size()]), { 62: 79, 999: 1 }).ok).toBeFalse();
  });

  it('a not-ok line keeps the valid picks price and text and drops the bad key', () => {
    const color = (): ProductVariantDto => ({ id: 70, name: 'Color', nameAr: 'اللون', values: [
      { id: 71, value: 'Red', valueAr: 'احمر', price: 5 },
      { id: 72, value: 'Black', valueAr: 'اسود', price: 6 },
    ] });
    const p = product(1.25, [size(), color()]);
    expect(resolveLine(p, { 62: 79, 70: 999 })).toEqual({ price: 3.75, optionsText: 'القياس: 28×40', ok: false, choices: { 62: 79 } });
    expect(resolveLine(p, { 62: 79, 999: 1 })).toEqual({ price: 3.75, optionsText: 'القياس: 28×40', ok: false, choices: { 62: 79 } });
  });

  it('cleaned choices drop single-value keys and keep real ones', () => {
    const line = resolveLine(product(1.25, [single(), size()]), { 3: 4, 62: 78 });
    expect(line).toEqual({ price: 0.25, optionsText: 'القياس: 20×30', ok: true, choices: { 62: 78 } });
  });

  it('uses English names when the Arabic ones are empty', () => {
    const p = product(1, [{ id: 5, name: 'Size', nameAr: '', values: [
      { id: 50, value: 'Small', valueAr: '', price: 2 },
      { id: 51, value: 'Large', valueAr: 'كبير', price: 3 },
    ] }]);
    expect(resolveLine(p, { 5: 50 }).optionsText).toBe('Size: Small');
    expect(resolveLine(p, { 5: 51 }).optionsText).toBe('Size: كبير');
  });

  it('cuts a long option text to 500 characters', () => {
    const longName = 'ا'.repeat(600);
    const p = product(1, [{ id: 5, name: 'Size', nameAr: longName, values: [
      { id: 50, value: 'Small', valueAr: 'صغير', price: 2 },
      { id: 51, value: 'Large', valueAr: 'كبير', price: 3 },
    ] }]);
    const line = resolveLine(p, { 5: 50 });
    expect(line.optionsText.length).toBe(500);
    expect(line.price).toBe(2);
  });
});
