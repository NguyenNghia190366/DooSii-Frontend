import AdminCodFeeTopUps from './pages/AdminCodFeeTopUps';
import AdminAnalytics from './pages/AdminAnalytics';
import AdminBankTransfers from './pages/AdminBankTransfers';
import AdminPaymentReviews from './pages/AdminPaymentReviews';
import ShopEvents from './pages/ShopEvents';
import UpcomingEvents from './components/UpcomingEvents';
import AdminWithdrawals from './pages/AdminWithdrawals';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AuthBootstrap from './components/AuthBootstrap';
import ErrorBoundary from './components/ErrorBoundary';
import RealtimeBootstrap from './components/RealtimeBootstrap';
import MainLayout from './components/layout/MainLayout';
import Home from './pages/Home';
import ProductCatalog from './components/ProductCatalog';
import MapPage from './pages/Map';
import ProductDetail from './pages/ProductDetail';
import ShopDetail from './pages/ShopDetail';
import ShopManagement from './pages/ShopManagement';
import ShopProductDetail from './pages/ShopProductDetail';
import CreateShopProduct from './pages/CreateShopProduct';
import CreateShopBatch from './pages/CreateShopBatch';
import ShopBatchDetail from './pages/ShopBatchDetail';
import EditShopBatch from './pages/EditShopBatch';
import ShopAddressChangeForm from './pages/ShopAddressChangeForm';
import AdminShopRelocations from './pages/AdminShopRelocations';
import AdminShopRelocationDetail from './pages/AdminShopRelocationDetail';

import Checkout from './pages/Checkout';
import Dashboard from './pages/Dashboard';
import Wallet from './pages/Wallet';
import CodFeeWallet from './pages/CodFeeWallet';
import ApiOrders from './pages/ApiOrders';
import ApiOrderDetail from './pages/ApiOrderDetail';
import ApiCheckout from './pages/ApiCheckout';
import PaymentReturn from './pages/PaymentReturn';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import Register from './pages/Register';
import Chat from './pages/ApiChat';
import HoldManagement from './pages/HoldManagement';
import CreatePickup from './pages/CreatePickup';
import UserProfile from './pages/UserProfile';
import ShopApplicationForm from './pages/ShopApplicationForm';
import AdminShopApplications from './pages/AdminShopApplications';
import AdminShopApplicationDetail from './pages/AdminShopApplicationDetail';
import ApiCommunityPostForm from './pages/ApiCommunityPostForm';
import AdminCommunityReports from './pages/AdminCommunityReports';
import AdminDisputes, { AdminDisputeDetail } from './pages/AdminDisputes';
import AdminReturns from './pages/AdminReturns';
import AdminSellerVerifications from './pages/ApiAdminPassVerifications';
import PassVerification from './pages/PassVerification';
import Community, { ApiCommunityPostDetail } from './pages/ApiCommunity';

function App() {
  return (
    <ErrorBoundary><AuthBootstrap><RealtimeBootstrap><BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/register" element={<Register />} />
        
        <Route path="/" element={<MainLayout />}>
          <Route index element={<Home />} />
          <Route path="discover" element={<ProductCatalog />} />
          <Route path="map" element={<MapPage />} />
          <Route path="product/:id" element={<ProductDetail />} />
          <Route path="shop/:shopId" element={<ShopDetail />} />
          <Route path="events" element={<div className="space-y-5"><h1 className="text-3xl font-bold">Sự kiện khui kiện</h1><UpcomingEvents /></div>} />
          <Route path="shop-management/events" element={<ShopEvents />} />
          <Route path="shop-management" element={<ShopManagement />} />
          <Route path="shop-management/products/new" element={<CreateShopProduct />} />
          <Route path="shop-management/products/batch" element={<CreateShopBatch />} />
          <Route path="shop-management/products/:id" element={<ShopProductDetail />} />
          <Route path="shop-batches/:id" element={<ShopBatchDetail />} />
          <Route path="shop-batches/:id/edit" element={<EditShopBatch />} />
          <Route path="shop-management/address-change" element={<ShopAddressChangeForm />} />

          <Route path="checkout" element={<Checkout />} />
          <Route path="checkout/:productId" element={<ApiCheckout />} />
          <Route path="checkout/pass/:postId" element={<ApiCheckout pass />} />
          <Route path="payment/success" element={<PaymentReturn />} />
          <Route path="payment/cancel" element={<PaymentReturn />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="wallet" element={<Wallet />} />
          <Route path="cod-fee-wallet" element={<CodFeeWallet />} />
          <Route path="admin/cod-fee-top-ups" element={<AdminCodFeeTopUps />} />
          <Route path="community" element={<Community />} />
          <Route path="community/new" element={<ApiCommunityPostForm />} />
          <Route path="community/posts/:postType/:id" element={<ApiCommunityPostDetail />} />
          <Route path="community/posts/:id" element={<ApiCommunityPostDetail />} />
          <Route path="community/posts/:id/edit" element={<ApiCommunityPostForm />} />
          <Route path="user-profile" element={<UserProfile />} />
          <Route path="pass-verification" element={<PassVerification />} />
          <Route path="open-shop" element={<ShopApplicationForm />} />
          <Route path="pass" element={<Navigate to="/community/new?type=pass" replace />} />
          <Route path="admin/analytics" element={<AdminAnalytics />} />
          <Route path="admin/bank-transfers" element={<AdminBankTransfers />} />
          <Route path="admin/payment-reviews" element={<AdminPaymentReviews />} />
          <Route path="admin/withdrawals" element={<AdminWithdrawals />} />
          <Route path="admin/disputes" element={<AdminDisputes />} />
          <Route path="admin/returns" element={<AdminReturns />} />
          <Route path="admin/disputes/:orderId" element={<AdminDisputeDetail />} />
          <Route path="admin/community-reports" element={<AdminCommunityReports />} />
          <Route path="admin/shop-applications" element={<AdminShopApplications />} />
          <Route path="admin/shop-applications/:id" element={<AdminShopApplicationDetail />} />
          <Route path="admin/shop-relocations" element={<AdminShopRelocations />} />
          <Route path="admin/shop-relocations/:id" element={<AdminShopRelocationDetail />} />
          <Route path="admin/seller-verifications" element={<AdminSellerVerifications />} />
          <Route path="orders" element={<ApiOrders />} />
          <Route path="orders/:id" element={<ApiOrderDetail />} />
          <Route path="holds" element={<HoldManagement />} />
          <Route path="holds/new/:productId" element={<CreatePickup />} />
          <Route path="holds/:id" element={<HoldManagement />} />
          <Route path="chat" element={<Chat />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter></RealtimeBootstrap></AuthBootstrap></ErrorBoundary>
  );
}

export default App;
