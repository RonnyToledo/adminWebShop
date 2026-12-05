const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const getAddons = (item) =>
  Array.isArray(item?.agregados) ? item.agregados : [];

export function calculateOrderEditSummary(desc, shippingCost = 0) {
  const items = Array.isArray(desc?.pedido) ? desc.pedido : [];
  const discount = toNumber(desc?.code?.discount);
  const itemSubtotal = items.reduce((sum, item) => {
    const packaging = toNumber(item?.embalaje);
    const productTotal =
      Math.max(0, toNumber(item?.Cant)) *
      (toNumber(item?.price) + packaging);
    const addonTotal = getAddons(item).reduce(
      (addonSum, addon) =>
        addonSum +
        Math.max(0, toNumber(addon?.cant)) *
          (toNumber(addon?.price) + packaging),
      0,
    );

    return sum + productTotal + addonTotal;
  }, 0);
  const subtotal = (itemSubtotal * (100 - discount)) / 100;
  const activeItems = items.filter(
    (item) =>
      Math.max(0, toNumber(item?.Cant)) > 0 ||
      getAddons(item).some((addon) => Math.max(0, toNumber(addon?.cant)) > 0),
  );
  const shipping = Math.max(0, toNumber(shippingCost));

  return {
    subtotal,
    total: subtotal + shipping,
    itemCount: activeItems.length,
  };
}
