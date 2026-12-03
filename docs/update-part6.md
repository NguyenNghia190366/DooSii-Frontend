> [!NOTE]
> **Historical Milestone (Part 6):** Các phần COD Fee Wallet (giữ phí 2.5%), Delivery Issues (deliveryIssueApi.js) và Online Returns (eturnApi.js) hiện đã được triển khai. Xem [04-FEATURES-AND-APIS.md](./04-FEATURES-AND-APIS.md).

# Update part 6

Implemented: file avatar selection with preview and Cloudinary upload on save; Shopper map uses `/stores/me`; removed nearby radius controls; clearer map buttons; denim login/register/checkout; dashboard event block and duplicate sales shortcut removed; verification shortcut hidden when `isAbleToSell`; buyer cancellation in order details; chat composer alignment and paginated shop product picker; QR/COD checkout.

Backend migration: `20261021040704_AddOrderPaymentMethod` adds Orders.PaymentMethod, backfilling PAYOS. Existing create-escrow endpoint accepts PAYOS (default) or COD. COD has zero escrow fee and retains the server shipping fee.

COD lifecycle: COD_PENDING → COD_IN_TRANSIT → COD_COMPLETED. Seller ships and confirms collection after receiving the full amount. COD does not expire after 15 minutes and never creates an escrow/wallet credit. Completed COD orders contribute to admin totals and can be reviewed. Carrier collection is manually confirmed; delivery failure/returns and automatic carrier integration are not implemented in this update. Escrow disputes/refunds remain specific to QR orders.

POST /api/Orders/{id}/cancel accepts `{ version }`: buyer only, PENDING_PAYMENT or COD_PENDING, releases only the reservation belonging to that order. Already-cancelled retries succeed. Paid/shipped orders are rejected. Existing signed late-payment reconciliation remains active.

POST /api/Orders/{id}/collect-cod accepts `{ version }`: seller only, COD_IN_TRANSIT, marks the product sold and order paid/completed atomically. Repeated successful collection is idempotent.

Validation: 132 frontend tests and 32 SQL/API order smoke checks passed. Smoke records cleaned up. PayOS tests use a fake provider; no real money transferred. Real Cloudinary upload has not been exercised in this update. Login, checkout COD totals and chat picker visually inspected with temporary preview data; previews removed before handoff.
