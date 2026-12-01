export function recoveryPayload(action, values) {
  const email = values.email.trim();
  if (!email || email.length > 256 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Nhập địa chỉ email hợp lệ.');
  if (action === 'send') return { email };
  const otpCode = values.otp.trim();
  if (!/^\d{6}$/.test(otpCode)) throw new Error('Mã OTP phải gồm đúng 6 chữ số.');
  if (action === 'verify') return { email, otpCode, purpose: 'ForgotPassword' };
  if (action !== 'reset') throw new Error('Thao tác không hợp lệ.');
  if (values.password.length < 8 || new TextEncoder().encode(values.password).length > 72) throw new Error('Mật khẩu cần ít nhất 8 ký tự và không quá 72 byte (ký tự có dấu có thể chiếm nhiều byte).');
  if (values.password !== values.confirm) throw new Error('Mật khẩu xác nhận không khớp.');
  return { email, otpCode, newPassword: values.password, confirmPassword: values.confirm };
}

export function recoveryError(error) {
  if (error.response?.status === 429) return 'Bạn thao tác quá nhanh. Vui lòng đợi một phút rồi thử lại.';
  const body = error.response?.data;
  if (error.response?.status >= 500) return 'Chưa thể xử lý khôi phục mật khẩu. Vui lòng thử lại sau.';
  const errors = Array.isArray(body?.errors) ? body.errors : Object.values(body?.errors || {}).flat();
  return errors?.filter(Boolean).join(' ') || body?.message || error.message || 'Không thể xử lý yêu cầu.';
}
