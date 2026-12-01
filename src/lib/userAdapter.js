export function adaptUser(user) {
  if (!user?.id || !['CasualUser', 'Shopper', 'Admin', 'Banned'].includes(user.role)) {
    throw new Error('Dữ liệu người dùng không hợp lệ. Vui lòng kiểm tra phiên bản backend.');
  }
  return {
    id: user.id, fullname: user.fullName, email: user.email,
    avatar: user.avatarUrl || '', role: user.role, isGoogle: user.isGoogle,
    status: user.status || (user.role === 'Banned' ? 'banned' : 'active'),
    isAbleToSell: user.role === 'Shopper', createdAt: user.createdAt,
  };
}

export function adaptApplication(item) {
  return {
    id: item.id, userId: item.userId, shopName: item.storeName,
    fullname: item.contactName || '', email: item.contactEmail || '', phone: item.phone || '',
    address: { type: (item.addressType || 'NEW').toLowerCase(), detail: item.address || '', area: '', province: '' },
    location: item.latitude != null && item.longitude != null ? { lat: item.latitude, lng: item.longitude } : null,
    establishedDate: item.establishedDate?.slice(0, 10) || '', taxCode: item.taxCode || '',
    media: (item.shopMediaUrls || []).map(url => ({ id: url, url, type: 'image/jpeg' })),
    cccdFront: { id: item.idCardFrontUrl, url: item.idCardFrontUrl },
    cccdBack: { id: item.idCardBackUrl, url: item.idCardBackUrl },
    status: item.kycStatus.toLowerCase(), rejectionReason: item.rejectionReason || '',
    createdAt: item.createdAt, updatedAt: item.updatedAt,
  };
}

export function applicationPayload(application) {
  const { address, location } = application;
  return {
    storeName: application.shopName.trim(), contactName: application.fullname.trim(),
    contactEmail: application.email.trim(), phone: application.phone.trim(),
    address: [address.detail, address.area, address.province].filter(Boolean).join(', '),
    addressType: address.type.toUpperCase(), latitude: location?.lat ?? null, longitude: location?.lng ?? null,
    establishedDate: application.establishedDate || null, taxCode: application.taxCode.trim(),
    shopMediaUrls: application.media.map(item => item.url),
    idCardFrontUrl: application.cccdFront.url, idCardBackUrl: application.cccdBack.url,
  };
}
