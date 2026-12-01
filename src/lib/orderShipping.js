export function shippingRequest(order, values) {
  const fixed = order.shippingOptionCode && order.shippingOptionCode !== 'SHOP';
  const shippingCarrier = (fixed ? order.shippingOptionCode : values.shippingCarrier || '').trim();
  const trackingCode = (values.trackingCode || '').trim();
  const controls = [...shippingCarrier, ...trackingCode].some(c => c.charCodeAt(0) < 32 || (c.charCodeAt(0) >= 127 && c.charCodeAt(0) <= 159));
  if (!shippingCarrier || !trackingCode || shippingCarrier.length > 100 || trackingCode.length > 100 || controls) throw new Error('Hãy nhập hãng và mã vận đơn hợp lệ, tối đa 100 ký tự.');
  return { shippingCarrier, trackingCode };
}
