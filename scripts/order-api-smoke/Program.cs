using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Security.Claims;
using System.Security.Cryptography;
using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Headers;
using Microsoft.IdentityModel.Tokens;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Doosii.DAL.Data;
using Doosii.DAL.Models;
using Doosii.DAL.Models.Store;
using Doosii.DAL.Models.Order;
using Doosii.BLL.DTOs;
using Doosii.BLL.Services;

using var config = JsonDocument.Parse(await File.ReadAllTextAsync("../BE/Doosii.API/appsettings.json"));
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString()).Options;
await using var db = new AppDbContext(options);
using var http = new HttpClient { BaseAddress = new Uri("http://localhost:5173/api/"), Timeout = TimeSpan.FromSeconds(60) };
var stamp = Guid.NewGuid().ToString("N");
var password = "OrderSmoke!" + stamp[..8];
User MakeUser(string label, string role) => new() { Email = $"order-{label}-{stamp}@example.com", FullName = label == "seller" ? "Shop kiểm thử đơn" : "Người mua kiểm thử " + label, Role = role, PasswordHash = BCrypt.Net.BCrypt.HashPassword(password) };
var seller = MakeUser("seller", "Shopper"); var buyer = MakeUser("buyer", "CasualUser"); var other = MakeUser("other", "CasualUser"); var outsider = MakeUser("outsider", "CasualUser"); var banned = MakeUser("banned", "Banned");
var users = new[] { seller, buyer, other, outsider, banned };
var category = new Category { Name = "Danh mục thử đơn", Slug = "order-" + stamp };
var store = new Store { Owner = seller, Name = "Shop kiểm thử checkout", IsActive = true, Address = "Thủ Đức", Latitude = 10.86, Longitude = 106.77, Phone = "0901234567" };
var products = new List<Product>(); var checks = 0;
var jsonOptions = new JsonSerializerOptions(JsonSerializerDefaults.Web);
const string signatureKey = "temporary-test-checksum-key-for-order-smoke-only";
void Check(bool valid, string label) { if (!valid) throw new Exception("FAIL: " + label); checks++; Console.WriteLine("PASS: " + label); }
string Token(User user) {
  var jwt = config.RootElement.GetProperty("JwtSettings");
  return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(jwt.GetProperty("Issuer").GetString(), jwt.GetProperty("Audience").GetString(),
    new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()), new Claim(ClaimTypes.Role, user.Role) }, expires: DateTime.UtcNow.AddMinutes(45),
    signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.GetProperty("SecretKey").GetString()!)), SecurityAlgorithms.HmacSha256)));
}
async Task<(int Status, JsonNode Body)> Send(string method, string url, JsonNode? body = null, User? user = null) {
  using var request = new HttpRequestMessage(new HttpMethod(method), url);
  if (user != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(user));
  if (body != null) request.Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json");
  using var response = await http.SendAsync(request); var raw = await response.Content.ReadAsStringAsync();
  if ((int)response.StatusCode >= 500) throw new Exception($"Server error {method} {url}: {raw}");
  return ((int)response.StatusCode, string.IsNullOrWhiteSpace(raw) ? new JsonObject() : JsonNode.Parse(raw)!);
}
async Task<JsonNode> Api(string method, string url, JsonNode? body = null, int expected = 200, User? user = null) {
  var result = await Send(method, url, body, user);
  if (result.Status != expected) throw new Exception($"Expected {expected}, got {result.Status} {method} {url}: {result.Body}");
  return result.Body["data"]?.DeepClone() ?? new JsonObject();
}
JsonNode Body(int productId, JsonNode quote) => JsonSerializer.SerializeToNode(new {
  productId, productVersion = quote["productVersion"]!.GetValue<string>(), clientRequestId = Guid.NewGuid(),
  receiverName = "Người nhận test", receiverPhone = "0901234567", shippingAddress = "123 Đường kiểm thử, Thủ Đức"
})!;
async Task<JsonNode> Create(Product product, User user) {
  var quote = await Api("GET", $"Orders/quote/{product.Id}", user: user);
  return await Api("POST", "Orders/create-escrow", Body(product.Id, quote), user: user);
}
async Task PrepareProvider(int orderId) {
  var details = new PaymentQrResponse { OrderId = orderId, IsSandbox = false, AccountNumber = "test-account", Amount = 156075, QrCodeData = "test-only-provider-data" };
  // Simulated verified provider response; no real gateway or money transfer is used.
  var stored = JsonSerializer.Serialize(details);
  await db.Orders.Where(o => o.Id == orderId).ExecuteUpdateAsync(s => s.SetProperty(o => o.PaymentLinkId, "test-link-" + orderId).SetProperty(o => o.PaymentDetailsJson, stored));
}
async Task TestProvider(int orderId) {
  var handler = new FakePayOsHandler(signatureKey);
  using var client = new HttpClient(handler);
  await using var ctx = new AppDbContext(options);
  var settings = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> {
    ["PayOS:ClientId"] = "test-client", ["PayOS:ApiKey"] = "test-api-key", ["PayOS:ChecksumKey"] = signatureKey
  }).Build();
  var service = new PaymentService(ctx, settings, new TestLogger<PaymentService>(), client);
  var first = await service.CreatePaymentQrAsync(orderId, buyer.Id);
  var second = await service.CreatePaymentQrAsync(orderId, buyer.Id);
  Check(!first.IsSandbox && first.Amount == 156075 && first.QrCodeData == "test-only-provider-data" && first.CheckoutUrl.StartsWith("https://pay.payos.vn/web/") && handler.Calls == 1 && second.CheckoutUrl == first.CheckoutUrl,
    "configured PayOS SDK stores provider QR and reuses it on retry without external network calls");
}
(PayOsWebhookPayload Payload, string Raw) Signed(int orderId, decimal amount, string reference) {
  var payload = new PayOsWebhookPayload { Success = true, Code = "00", Desc = "success", Data = new PayOsWebhookData {
    OrderCode = orderId, Amount = decimal.Parse(amount.ToString("G29", System.Globalization.CultureInfo.InvariantCulture), System.Globalization.CultureInfo.InvariantCulture), Code = "00", Desc = "success", Currency = "VND", Reference = reference,
    AccountNumber = "test-account", Description = "DOSI " + orderId, TransactionDateTime = "2026-10-14 12:00:00", PaymentLinkId = "test-link-" + orderId
  } };
  var node = JsonSerializer.SerializeToNode(payload, jsonOptions)!;
  var fields = node["data"]!.AsObject().OrderBy(p => p.Key, StringComparer.Ordinal).Select(p => p.Key + "=" + (p.Value?.ToString() ?? ""));
  payload.Signature = Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(signatureKey), Encoding.UTF8.GetBytes(string.Join("&", fields)))).ToLowerInvariant();
  return (payload, JsonSerializer.Serialize(payload, jsonOptions));
}
async Task<bool> Webhook((PayOsWebhookPayload Payload, string Raw) data) {
  await using var context = new AppDbContext(options);
  var settings = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> { ["PayOS:ChecksumKey"] = signatureKey }).Build();
  return await new PaymentService(context, settings, NullLogger<PaymentService>.Instance).ProcessPayOsWebhookAsync(data.Payload, data.Raw);
}
if (args.Contains("--pay-ui")) {
  using var fixture = JsonDocument.Parse(await File.ReadAllTextAsync(".codex-tmp/order-ui.json"));
  var email = fixture.RootElement.GetProperty("buyerEmail").GetString()!;
  if (!email.StartsWith("order-buyer-") || !email.EndsWith("@example.com")) throw new Exception("Not an order smoke fixture");
  var fixtureProduct = fixture.RootElement.GetProperty("productId").GetInt32();
  var fixtureStore = fixture.RootElement.GetProperty("storeId").GetInt32();
  var target = await db.Orders.AsNoTracking().SingleAsync(o => o.Buyer.Email == email && o.Status == OrderStatus.PendingPayment && o.Items.Any(i => i.ProductId == fixtureProduct));
  if (!await db.Products.AnyAsync(p => p.Id == fixtureProduct && p.StoreId == fixtureStore && p.Store.Owner.Email.StartsWith("order-seller-") && p.ReservedOrderId == target.Id)) throw new Exception("Fixture ownership mismatch");
  await PrepareProvider(target.Id);
  Check(await Webhook(Signed(target.Id, target.TotalAmount, "ui-paid-" + target.Id)), "temporary UI order receives a signed simulated payment");
  Console.WriteLine("UI fixture order paid: " + target.Id); return;
}
try {
  db.Users.AddRange(users); db.Categories.Add(category); await db.SaveChangesAsync();
  db.MerchantProfiles.Add(new MerchantProfile { UserId = seller.Id, StoreName = store.Name, Address = store.Address, Phone = store.Phone, KycStatus = "APPROVED", IdCardFrontUrl = "https://example.com/front.jpg", IdCardBackUrl = "https://example.com/back.jpg" });
  store.Locations.Add(new StoreLocation { Latitude = store.Latitude, Longitude = store.Longitude, Address = store.Address }); db.Stores.Add(store); await db.SaveChangesAsync();
  for (var i = 0; i < 7; i++) { var p = new Product { StoreId = store.Id, CategoryId = category.Id, Title = "Áo thử checkout " + (i+1), Price = 123000, ConditionPercent = 85, Status = "AVAILABLE" }; p.Images.Add(new ProductImage { ImageUrl = "http://localhost:5173/YorForgerUser.jpg" }); products.Add(p); }
  db.Products.AddRange(products); await db.SaveChangesAsync();
  await Api("GET", "Orders/my-purchases", expected: 401); Check(true, "order data requires login");
  var quote = await Api("GET", $"Orders/quote/{products[0].Id}", user: buyer);
  Check(quote["productPrice"]!.GetValue<decimal>() == 123000 && quote["shippingFee"]!.GetValue<decimal>() == 30000 && quote["escrowFee"]!.GetValue<decimal>() == 3075 && quote["totalAmount"]!.GetValue<decimal>() == 156075, "server quote calculates 2.5 percent fee and shipping");
  await Api("GET", $"Orders/quote/{products[0].Id}", expected: 409, user: seller); await Api("POST", "Orders/create-escrow", Body(products[0].Id, quote), 409, seller); Check(true, "owner cannot purchase their own product");
  await Api("POST", "Orders/create-escrow", Body(products[0].Id, quote), 403, banned); Check(true, "banned buyer cannot create order");
  var body = Body(products[0].Id, quote); body["sellerId"] = outsider.Id; body["productPrice"] = 1; body["shippingFee"] = 0; body["productName"] = "FAKE";
  var order = await Api("POST", "Orders/create-escrow", body, user: buyer); var id = order["id"]!.GetValue<int>();
  Check(order["sellerId"]!.GetValue<int>() == seller.Id && order["totalAmount"]!.GetValue<decimal>() == 156075 && order["items"]![0]!["productNameSnapshot"]!.GetValue<string>() == products[0].Title, "client seller/name/price/shipping are ignored in favor of DB values");
  var persisted = await db.Products.AsNoTracking().SingleAsync(p => p.Id == products[0].Id); Check(persisted.Status == "LOCKED" && persisted.ReservedOrderId == id, "created order atomically owns product reservation");
  var retry = await Api("POST", "Orders/create-escrow", body, user: buyer); Check(retry["id"]!.GetValue<int>() == id && await db.Orders.CountAsync(o => o.BuyerId == buyer.Id) == 1, "same request ID returns original order without duplicate");
  var raceQuote = await Api("GET", $"Orders/quote/{products[1].Id}", user: buyer); var sameBody = Body(products[1].Id, raceQuote);
  var retries = await Task.WhenAll(Send("POST", "Orders/create-escrow", sameBody, buyer), Send("POST", "Orders/create-escrow", sameBody, buyer)); Check(retries.All(r => r.Status == 200) && retries[0].Body["data"]!["id"]!.GetValue<int>() == retries[1].Body["data"]!["id"]!.GetValue<int>(), "concurrent retries create only one order");
  var competingQuote = await Api("GET", $"Orders/quote/{products[2].Id}", user: buyer);
  var competing = await Task.WhenAll(Send("POST", "Orders/create-escrow", Body(products[2].Id, competingQuote), buyer), Send("POST", "Orders/create-escrow", Body(products[2].Id, competingQuote), other)); Check(competing.Count(r => r.Status == 200) == 1 && competing.Count(r => r.Status == 409) == 1 && await db.OrderItems.CountAsync(i => i.ProductId == products[2].Id) == 1, "two buyers compete for one product without orphan orders");
  var staleQuote = await Api("GET", $"Orders/quote/{products[3].Id}", user: buyer); await db.Products.Where(p => p.Id == products[3].Id).ExecuteUpdateAsync(s => s.SetProperty(p => p.Price, 125000)); await Api("POST", "Orders/create-escrow", Body(products[3].Id, staleQuote), 409, buyer); Check(!await db.OrderItems.AnyAsync(i => i.ProductId == products[3].Id), "changed price/version rejects stale quote without creating an order");
  await db.Products.Where(p => p.Id == products[3].Id).ExecuteUpdateAsync(s => s.SetProperty(p => p.IsPublished, false)); await Api("GET", $"Orders/quote/{products[3].Id}", expected: 409, user: buyer); Check(true, "hidden product cannot be quoted/purchased");
  await Api("GET", $"Orders/{id}", expected: 403, user: outsider); await Api("GET", $"Payments/order/{id}/status", expected: 403, user: outsider); await Api("POST", "Payments/payos-qr", new JsonObject { ["orderId"] = id }, 403, seller); Check(true, "order/payment private; seller cannot create buyer QR");
  var purchases = await Api("GET", "Orders/my-purchases", user: buyer); var sales = await Api("GET", "Orders/my-sales", user: seller); Check(purchases.AsArray().All(o => o!["buyerId"]!.GetValue<int>() == buyer.Id) && sales.AsArray().All(o => o!["sellerId"]!.GetValue<int>() == seller.Id), "purchase and sales endpoints scope by logged-in participant");
  var ship = new JsonObject { ["version"] = order["version"]!.DeepClone(), ["shippingCarrier"] = "Test carrier", ["trackingCode"] = "TEST123" }; await Api("POST", $"Orders/{id}/ship", ship, 409, seller);
  var qr = await Api("POST", "Payments/payos-qr", new JsonObject { ["orderId"] = id }, user: buyer); Check(qr["isSandbox"]!.GetValue<bool>() && qr["checkoutUrl"]!.GetValue<string>() == "" && qr["accountNumber"]!.GetValue<string>() == "" && qr["qrCodeData"]!.GetValue<string>().StartsWith("DOOSII DEMO"), "unconfigured gateway returns explicit non-payment demo QR without fake bank details");
  Check((await Api("GET", $"Orders/{id}", user: buyer))["status"]!.GetValue<string>() == "PENDING_PAYMENT", "demo QR never confirms payment");
  var testSignature = new JsonObject { ["success"] = true, ["code"] = "00", ["signature"] = "TEST_SIGNATURE", ["data"] = new JsonObject { ["orderCode"] = id, ["amount"] = 156075, ["code"] = "00", ["reference"] = "FAKE" } }; await Api("POST", "Payments/webhook", testSignature, 400); Check(true, "public webhook rejects test signature");
  await TestProvider(id); var valid = Signed(id, 156075, "paid-" + stamp); var tamperedRaw = JsonNode.Parse(valid.Raw)!; tamperedRaw["data"]!["amount"] = 1; Check(!await Webhook((valid.Payload, tamperedRaw.ToJsonString())), "signature covers actual raw webhook data");
  var paid = await Task.WhenAll(Webhook(valid), Webhook(valid)); Check(paid.All(value => value) && await db.EscrowTransactions.CountAsync(e => e.OrderId == id) == 1 && await db.PaymentLogs.CountAsync(p => p.OrderId == id) == 1, "simultaneous valid webhook retries credit exactly one escrow ledger entry");
  Check((await Api("GET", $"Payments/order/{id}/status", user: buyer))["orderStatus"]!.GetValue<string>() == "ESCROW_HOLDING", "verified exact payment updates API status");
  order = await Api("GET", $"Orders/{id}", user: seller); ship["version"] = order["version"]!.DeepClone(); await Api("POST", $"Orders/{id}/ship", ship, 403, buyer);
  var ships = await Task.WhenAll(Send("POST", $"Orders/{id}/ship", ship, seller), Send("POST", $"Orders/{id}/ship", ship, seller)); Check(ships.Count(s => s.Status == 200) == 1 && ships.Count(s => s.Status == 409) == 1, "seller ships once; stale repeat conflicts");
  order = await Api("GET", $"Orders/{id}", user: buyer); var confirmation = new JsonObject { ["version"] = order["version"]!.DeepClone() }; await Api("POST", $"Orders/{id}/confirm-received", confirmation, 403, seller);
  var confirmations = await Task.WhenAll(Send("POST", $"Orders/{id}/confirm-received", confirmation, buyer), Send("POST", $"Orders/{id}/confirm-received", confirmation, buyer)); Check(confirmations.Count(r => r.Status == 200) == 1 && confirmations.Count(r => r.Status == 409) == 1, "buyer receipt confirmed once under concurrency");
  Check((await db.Products.AsNoTracking().SingleAsync(p => p.Id == products[0].Id)).Status == "SOLD" && await db.EscrowTransactions.CountAsync(e => e.OrderId == id && e.Status == EscrowStatus.Released) == 1, "receipt completes order, releases ledger and marks product SOLD atomically");
  var wrongOrder = await Create(products[4], buyer); var wrongId = wrongOrder["id"]!.GetValue<int>(); await PrepareProvider(wrongId); Check(await Webhook(Signed(wrongId, 1, "wrong-" + stamp)) && !await db.EscrowTransactions.AnyAsync(e => e.OrderId == wrongId) && await db.PaymentLogs.AnyAsync(p => p.OrderId == wrongId && p.ProcessingStatus == "REVIEW_REQUIRED"), "signed wrong amount quarantined without marking paid");
  var expiredOrder = await Create(products[5], buyer); var expiredId = expiredOrder["id"]!.GetValue<int>(); await PrepareProvider(expiredId); await db.Orders.Where(o => o.Id == expiredId).ExecuteUpdateAsync(s => s.SetProperty(o => o.CreatedAt, DateTime.UtcNow.AddMinutes(-16)));
  var expiredStatus = await Api("GET", $"Payments/order/{expiredId}/status", user: buyer); Check(expiredStatus["orderStatus"]!.GetValue<string>() == "CANCELLED" && (await db.Products.AsNoTracking().SingleAsync(p => p.Id == products[5].Id)).Status == "AVAILABLE", "expired payment status cancels order and unlocks its product");
  await Api("POST", "Payments/payos-qr", new JsonObject { ["orderId"] = expiredId }, 409, buyer); var newOrder = await Create(products[5], other); var newId = newOrder["id"]!.GetValue<int>(); Check(await Webhook(Signed(expiredId, 156075, "late-" + stamp)) && (await db.Products.AsNoTracking().SingleAsync(p => p.Id == products[5].Id)).ReservedOrderId == newId && !await db.EscrowTransactions.AnyAsync(e => e.OrderId == expiredId), "late payment cannot take over or unlock a newer reservation");
  await using (var ctx = new AppDbContext(options)) { var service = new OrderService(ctx, new MockProductLockService(ctx, NullLogger<MockProductLockService>.Instance), NullLogger<OrderService>.Instance, new ConfigurationBuilder().Build()); Check(await service.CancelExpiredOrdersAsync() >= 0 && (await db.Products.AsNoTracking().SingleAsync(p => p.Id == products[5].Id)).ReservedOrderId == newId, "expiry worker preserves newer reservation"); }
  var cancelOrder = await Create(products[6], buyer); var cancelId = cancelOrder["id"]!.GetValue<int>();
  var cancelBody = new JsonObject { ["version"] = cancelOrder["version"]!.DeepClone() };
  await Api("POST", $"Orders/{cancelId}/cancel", cancelBody, 403, outsider);
  await Api("POST", $"Orders/{cancelId}/cancel", new JsonObject { ["version"] = "stale" }, 409, buyer);
  await PrepareProvider(cancelId);
  cancelOrder = await Api("GET", $"Orders/{cancelId}", user: buyer);
  cancelBody["version"] = cancelOrder["version"]!.DeepClone();
  await Api("POST", $"Orders/{cancelId}/cancel", cancelBody, user: buyer);
  await Api("POST", $"Orders/{cancelId}/cancel", cancelBody, user: buyer);
  Check((await db.Products.AsNoTracking().SingleAsync(p => p.Id == products[6].Id)).Status == "AVAILABLE", "buyer cancellation releases product; duplicate is safe; outsider and stale version rejected");
  Check(await Webhook(Signed(cancelId, 156075, "cancel-late-" + stamp)) && !await db.EscrowTransactions.AnyAsync(e => e.OrderId == cancelId), "late payment after cancellation never credits escrow");
  var codQuote = await Api("GET", $"Orders/quote/{products[6].Id}", user: buyer);
  var codBody = Body(products[6].Id, codQuote); codBody["paymentMethod"] = "COD";
  var cod = await Api("POST", "Orders/create-escrow", codBody, user: buyer); var codId = cod["id"]!.GetValue<int>();
  Check(cod["status"]!.GetValue<string>() == "COD_PENDING" && cod["escrowFee"]!.GetValue<decimal>() == 0 && cod["totalAmount"]!.GetValue<decimal>() == 153000, "COD server total excludes escrow fee");
  await Api("POST", "Payments/payos-qr", new JsonObject { ["orderId"] = codId }, 409, buyer);
  await db.Orders.Where(o => o.Id == codId).ExecuteUpdateAsync(s => s.SetProperty(o => o.CreatedAt, DateTime.UtcNow.AddMinutes(-20)));
  Check((await Api("GET", $"Payments/order/{codId}/status", user: buyer))["orderStatus"]!.GetValue<string>() == "COD_PENDING", "COD does not expire at QR deadline");
  cod = await Api("GET", $"Orders/{codId}", user: buyer);
  var codShip = new JsonObject { ["version"] = cod["version"]!.DeepClone(), ["shippingCarrier"] = "COD test", ["trackingCode"] = "COD123" };
  await Api("POST", $"Orders/{codId}/ship", codShip, 403, buyer);
  cod = await Api("POST", $"Orders/{codId}/ship", codShip, user: seller);
  var codConfirm = new JsonObject { ["version"] = cod["version"]!.DeepClone() };
  await Api("POST", $"Orders/{codId}/cancel", codConfirm, 409, buyer);
  await Api("POST", $"Orders/{codId}/collect-cod", codConfirm, 403, buyer);
  cod = await Api("POST", $"Orders/{codId}/collect-cod", codConfirm, user: seller);
  await Api("POST", $"Orders/{codId}/collect-cod", codConfirm, user: seller);
  Check(cod["status"]!.GetValue<string>() == "COD_COMPLETED" && !await db.EscrowTransactions.AnyAsync(e => e.OrderId == codId) && (await db.Products.AsNoTracking().SingleAsync(p => p.Id == products[6].Id)).Status == "SOLD", "COD completion marks product sold with no wallet escrow");
  Console.WriteLine($"Order smoke passed: {checks} checks.");
  if (args.Contains("--ui")) { Directory.CreateDirectory(".codex-tmp"); await File.WriteAllTextAsync(".codex-tmp/order-ui.json", JsonSerializer.Serialize(new { buyerEmail = buyer.Email, sellerEmail = seller.Email, password, productId = products[6].Id, completedOrderId = id, pendingOrderId = wrongId, storeId = store.Id })); Console.WriteLine("Temporary order UI fixture ready."); var until = DateTime.UtcNow.AddMinutes(20); while (!File.Exists(".codex-tmp/order-ui.done") && DateTime.UtcNow < until) await Task.Delay(500); }
} finally {
  db.ChangeTracker.Clear(); var ids = users.Select(u => u.Id).Where(i => i > 0).ToArray(); var orderIds = await db.Orders.Where(o => ids.Contains(o.BuyerId) || ids.Contains(o.SellerId)).Select(o => o.Id).ToListAsync();
  await db.Disputes.Where(d => orderIds.Contains(d.OrderId)).ExecuteDeleteAsync(); await db.PaymentLogs.Where(p => orderIds.Contains(p.OrderId)).ExecuteDeleteAsync(); await db.EscrowTransactions.Where(e => orderIds.Contains(e.OrderId)).ExecuteDeleteAsync(); await db.OrderItems.Where(i => orderIds.Contains(i.OrderId)).ExecuteDeleteAsync(); await db.Orders.Where(o => orderIds.Contains(o.Id)).ExecuteDeleteAsync();
  if (store.Id > 0) { var productIds = await db.Products.Where(p => p.StoreId == store.Id).Select(p => p.Id).ToListAsync(); await db.ProductImages.Where(p => productIds.Contains(p.ProductId)).ExecuteDeleteAsync(); await db.Products.Where(p => p.StoreId == store.Id).ExecuteDeleteAsync(); await db.StoreLocations.Where(l => l.StoreId == store.Id).ExecuteDeleteAsync(); await db.Stores.Where(s => s.Id == store.Id).ExecuteDeleteAsync(); }
  await db.MerchantProfiles.Where(p => ids.Contains(p.UserId)).ExecuteDeleteAsync(); await db.RefreshTokens.Where(r => ids.Contains(r.UserId)).ExecuteDeleteAsync(); await db.Users.Where(u => ids.Contains(u.Id)).ExecuteDeleteAsync(); if (category.Id > 0) await db.Categories.Where(c => c.Id == category.Id).ExecuteDeleteAsync(); Console.WriteLine("Temporary order smoke records removed.");
}

sealed class FakePayOsHandler(string key) : HttpMessageHandler {
  public int Calls { get; private set; }
  protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) {
    Calls++;
    Console.WriteLine("Test provider request: " + request.Method + " " + request.RequestUri!.AbsolutePath);
    if (request.Method != HttpMethod.Post || !request.RequestUri!.AbsolutePath.EndsWith("/v2/payment-requests")) throw new Exception("Unexpected provider request; real network is disabled");
    var body = JsonNode.Parse(await request.Content!.ReadAsStringAsync(cancellationToken))!;
    if (body["amount"]!.GetValue<long>() != 156075 || body["expiredAt"] == null) throw new Exception("Incorrect PayOS amount/expiry");
    var id = body["orderCode"]!.GetValue<long>();
    var data = new JsonObject { ["bin"] = "970422", ["accountNumber"] = "test-account", ["accountName"] = "Test only", ["amount"] = 156075,
      ["description"] = "DOSI " + id, ["orderCode"] = id, ["currency"] = "VND", ["paymentLinkId"] = "test-link-" + id,
      ["status"] = "PENDING", ["checkoutUrl"] = "https://pay.payos.vn/web/test-link-" + id, ["qrCode"] = "test-only-provider-data" };
    var dataForSdk = JsonSerializer.Deserialize<PayOS.Models.V2.PaymentRequests.CreatePaymentLinkResponse>(data.ToJsonString())!;
    var signature = new PayOS.Crypto.CryptoProvider().CreateSignatureFromObject(dataForSdk, key);
    return new HttpResponseMessage(System.Net.HttpStatusCode.OK) { Content = new StringContent(new JsonObject { ["code"] = "00", ["desc"] = "success", ["data"] = data, ["signature"] = signature }.ToJsonString(), Encoding.UTF8, "application/json") };
  }
}
sealed class TestLogger<T> : Microsoft.Extensions.Logging.ILogger<T> {
  public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
  public bool IsEnabled(Microsoft.Extensions.Logging.LogLevel level) => true;
  public void Log<TState>(Microsoft.Extensions.Logging.LogLevel level, Microsoft.Extensions.Logging.EventId id, TState state, Exception? exception, Func<TState,Exception?,string> formatter) {
    if (exception != null) Console.WriteLine("Test gateway exception: " + exception.GetType().Name + " " + exception.Message);
  }
}
