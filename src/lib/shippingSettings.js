export function shippingSettingsPayload(values, version) {
  if (Array.isArray(values.carriers)) {
    if (values.enabled && !values.carriers.some(c => c.enabled)) throw new Error('Hãy bật ít nhất một đơn vị vận chuyển.');
    if (new Set(values.carriers.map(c => c.code)).size !== values.carriers.length) throw new Error('Mỗi đơn vị vận chuyển chỉ có một bảng phí.');
    const carriers = values.carriers.map(c => {
      const validated = shippingSettingsPayload({ ...values, carriers: undefined, sameProvinceFee: c.sameProvinceFee, otherProvinceFee: c.otherProvinceFee }, version);
      if (!c.code) throw new Error('Hãy chọn đơn vị vận chuyển.');
      return { code: c.code, enabled: !!c.enabled, sameProvinceFee: validated.sameProvinceFee, otherProvinceFee: validated.otherProvinceFee };
    });
    const base = shippingSettingsPayload({ ...values, carriers: undefined, sameProvinceFee: 0, otherProvinceFee: 0 }, version);
    return { ...base, carriers };
  }
  if (!/^\d{2}$/.test(values.provinceCode || '') || !values.senderAddress?.trim()) throw new Error('Hãy chọn tỉnh/thành và nhập địa chỉ gửi hàng.');
  const fees = ['sameProvinceFee', 'otherProvinceFee'].map(key => {
    const raw = String(values[key] ?? '').trim();
    if (!/^\d+$/.test(raw) || Number(raw) > 1000000) throw new Error('Phí ship phải là số tiền nguyên từ 0 đến 1.000.000đ.');
    return Number(raw);
  });
  return { enabled: !!values.enabled, provinceCode: values.provinceCode, senderAddress: values.senderAddress.trim(), sameProvinceFee: fees[0], otherProvinceFee: fees[1], version: version || null };
}
