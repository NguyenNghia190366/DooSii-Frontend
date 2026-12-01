export function walletAccessResponse(data) {
  if (typeof data?.canUseWallet !== 'boolean') throw new Error('Quyền sử dụng ví trả về chưa hợp lệ. Vui lòng thử lại.');
  return data;
}

export function walletAccessState(resource) {
  if (resource.loading) return 'LOADING';
  if (resource.error || typeof resource.data?.canUseWallet !== 'boolean') return 'ERROR';
  return resource.data.canUseWallet ? 'ALLOWED' : 'DENIED';
}
