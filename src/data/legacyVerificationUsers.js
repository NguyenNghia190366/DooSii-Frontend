// Prototype identities retained only for the separate seller-verification screen.
// API authentication and commerce never use these as server records.
export const usersData = [
  {
    id: 1,
    fullname: "Nguyễn Thị An",
    email: "AnNguyen@gmail.com",
    cccd: null,
    mattruocCCCD: null,
    matsauCCCD: null,
    isAbleToSell: false,
    status: "active",
    avatar: "/AnyaForgerAvatar.png",
    role: "CasualUser"
  },
  {
    id: 2,
    fullname: "Trần Văn Lợi",
    email: "LoiTran@gmail.com",
    cccd: "079090123456",
    mattruocCCCD: null,
    matsauCCCD: null,
    isAbleToSell: false,
    status: "active",
    avatar: "/LoidForgerUser.png",
    role: "CasualUser"
  },
  {
    id: 3,
    fullname: "Nguyễn Thị Dung",
    email: "DungNguyen@gmail.com",
    cccd: "079090654321",
    mattruocCCCD: "mock_url_front",
    matsauCCCD: "mock_url_back",
    isAbleToSell: true,
    status: "active",
    avatar: "/YorForgerUser.png",
    role: "Shopper"
  },
  {
    id: 4,
    fullname: "Quản Trị Cậu Trắng",
    email: "Admin@gmail.com",
    cccd: "079090999999",
    mattruocCCCD: "mock_url_front",
    matsauCCCD: "mock_url_back",
    isAbleToSell: false,
    status: "active",
    avatar: "/BonForgerUser.png",
    role: "Admin"
  }
];
