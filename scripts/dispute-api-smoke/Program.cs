using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Security.Claims;
using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Headers;
using Microsoft.IdentityModel.Tokens;
using Microsoft.EntityFrameworkCore;
using Doosii.DAL.Data;
using Doosii.DAL.Models;
using Doosii.DAL.Models.Store;
using Doosii.DAL.Models.Order;

using var config = JsonDocument.Parse(await File.ReadAllTextAsync("../BE/Doosii.API/appsettings.json"));
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString()).Options;
await using var db = new AppDbContext(options);
using var http = new HttpClient { BaseAddress = new Uri("http://localhost:5173/api/"), Timeout = TimeSpan.FromSeconds(45) };
var stamp = Guid.NewGuid().ToString("N");
User MakeUser(string name, string role = "CasualUser") => new() { Email = $"dispute-smoke-{name}-{stamp}@example.com", FullName = "Khiếu nại test " + name, Role = role, PasswordHash = args.Contains("--ui") ? BCrypt.Net.BCrypt.HashPassword("DisputeTest123!") : "unused-test-only" };
var buyer = MakeUser("buyer"); var seller = MakeUser("seller", "Shopper"); var other = MakeUser("other"); var admin = MakeUser("admin", "Admin");
var users = new[] { buyer, seller, other, admin };
var category = new Category { Name = "Kiểm thử khiếu nại", Slug = "dispute-" + stamp };
var store = new Store { Owner = seller, Name = "Shop kiểm thử khiếu nại", IsActive = true };
var products = new List<Product>(); var orders = new List<Order>(); var checks = 0;
void Check(bool valid, string label) { if (!valid) throw new Exception("FAIL: " + label); checks++; Console.WriteLine("PASS: " + label); }
string Token(User user) {
    var jwt = config.RootElement.GetProperty("JwtSettings");
    return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(jwt.GetProperty("Issuer").GetString(), jwt.GetProperty("Audience").GetString(),
        new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()), new Claim(ClaimTypes.Role, user.Role) }, expires: DateTime.UtcNow.AddMinutes(30), signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.GetProperty("SecretKey").GetString()!)), SecurityAlgorithms.HmacSha256)));
}
async Task<JsonNode> Api(string method, string path, User? user = null, object? body = null, int expected = 200) {
    using var request = new HttpRequestMessage(new HttpMethod(method), path);
    if (user != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(user));
    if (body != null) request.Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
    using var response = await http.SendAsync(request); var raw = await response.Content.ReadAsStringAsync();
    if (expected == 0) { if ((int)response.StatusCode is not (200 or 400 or 409)) throw new Exception($"Unexpected concurrent response: {(int)response.StatusCode}: {raw}"); return JsonValue.Create((int)response.StatusCode)!; }
    if ((int)response.StatusCode != expected) throw new Exception($"{method} {path}: expected {expected}, got {(int)response.StatusCode}: {raw}");
    return string.IsNullOrWhiteSpace(raw) ? new JsonObject() : JsonNode.Parse(raw)!["data"]?.DeepClone() ?? new JsonObject();
}
object Evidence(string reason = "Sản phẩm không đúng mô tả") => new { reason, evidenceImages = new[] { "https://example.com/dispute-a.png", "https://example.com/dispute-b.png" }, buyerId = other.Id };
try {
    db.Users.AddRange(users); db.Categories.Add(category); await db.SaveChangesAsync(); db.Stores.Add(store); await db.SaveChangesAsync();
    for (var i = 0; i < 10; i++) { var product = new Product { StoreId = store.Id, CategoryId = category.Id, Title = "Áo thử khiếu nại " + i, Price = 100000m, Status = i is 1 or 3 or 6 ? "SOLD" : "LOCKED" }; products.Add(product); db.Products.Add(product); }
    await db.SaveChangesAsync();
    for (var i = 0; i < products.Count; i++) {
        var status = i == 4 ? OrderStatus.PendingPayment : i is 1 or 3 or 6 ? OrderStatus.CompletedReleased : OrderStatus.InTransit;
        var order = new Order { BuyerId = buyer.Id, SellerId = seller.Id, ProductPrice = 100000m, ShippingFee = 20000m, EscrowFee = 2500m, TotalAmount = 122500m,
            Status = status, ReceiverName = "Người kiểm thử", ReceiverPhone = "0901234567", ShippingAddress = "Thủ Đức", ShippingCarrier = "Đơn vị test", TrackingCode = "TEST-" + stamp + i,
            CompletedAt = i == 1 ? DateTime.UtcNow.AddHours(-1) : i == 3 ? DateTime.UtcNow.AddHours(-26) : null,
            DeliveredAt = i == 2 ? DateTime.UtcNow.AddHours(-26) : i == 7 ? DateTime.UtcNow.AddHours(-1) : null };
        order.Items.Add(new OrderItem { ProductId = products[i].Id, ProductNameSnapshot = products[i].Title, PriceSnapshot = 100000m });
        if (i is not (4 or 5)) order.EscrowTransactions.Add(new EscrowTransaction { Amount = 122500m, Status = status == OrderStatus.CompletedReleased ? EscrowStatus.Released : EscrowStatus.Holding, ReleasedAt = status == OrderStatus.CompletedReleased ? DateTime.UtcNow.AddHours(-1) : null });
        orders.Add(order); db.Orders.Add(order);
    }
    await db.SaveChangesAsync();
    for (var i = 0; i < products.Count; i++) products[i].ReservedOrderId = orders[i].Id;
    await db.SaveChangesAsync();
    if (args.Contains("--ui")) {
        await File.WriteAllTextAsync(".codex-tmp/dispute-ui.json", JsonSerializer.Serialize(new { buyerEmail = buyer.Email, sellerEmail = seller.Email, adminEmail = admin.Email, password = "DisputeTest123!", orderId = orders[0].Id, expiredOrderId = orders[2].Id }));
        Console.WriteLine("UI fixture ready. Press Enter to clean up.");
        await Task.Run(() => Console.ReadLine());
        return;
    }
    string PathFor(int i) => $"Orders/{orders[i].Id}/dispute";
    await Api("GET", PathFor(0), expected: 401); await Api("POST", PathFor(0), body: Evidence(), expected: 401);
    await Api("GET", PathFor(0), other, expected: 403); await Api("POST", PathFor(0), seller, Evidence(), 403);
    await Api("GET", PathFor(0), buyer, expected: 404); await Api("GET", PathFor(0), seller, expected: 404);
    Check(true, "only authenticated buyer/seller/admin may access dispute; seller cannot create");
    var details = await Api("GET", $"Orders/{orders[0].Id}", buyer);
    Check(details["canOpenDispute"]!.GetValue<bool>(), "server eligibility enables in-transit buyer flow");
    foreach (var index in new[] { 2, 3, 4, 6 }) {
        var data = await Api("GET", $"Orders/{orders[index].Id}", buyer);
        Check(!data["canOpenDispute"]!.GetValue<bool>(), "server disables expired/unpaid/unknown-completion case " + index);
        await Api("POST", PathFor(index), buyer, Evidence(), 400);
    }
    await Api("POST", PathFor(5), buyer, Evidence(), 400);
    Check(await db.Orders.Where(o => o.Id == orders[5].Id).Select(o => o.Status).SingleAsync() == OrderStatus.InTransit, "missing escrow cannot create dispute or alter order");
    await db.Users.Where(u => u.Id == buyer.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.Role, "Banned"));
    await Api("POST", PathFor(9), buyer, Evidence(), 403); await Api("GET", PathFor(9), buyer, expected: 403);
    await db.Users.Where(u => u.Id == buyer.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.Role, "CasualUser"));
    Check(true, "database ban is enforced even with an older JWT");
    foreach (var body in new object[] { new { reason = " " }, new { reason = "x", evidenceVideoUrl = "javascript:alert(1)" }, new { reason = "x", evidenceVideoUrl = "http://example.com/video" }, new { reason = "x", evidenceImages = new[] { "https://example.com/same", "https://example.com/same" } }, new { reason = "x", evidenceImages = Enumerable.Repeat("https://example.com/a", 6).ToArray() } }) await Api("POST", PathFor(8), buyer, body, 400);
    Check(true, "blank reason/unsafe video/duplicate or excessive images fail before state transition");
    var concurrent = await Task.WhenAll(Api("POST", PathFor(0), buyer, Evidence(), 0), Api("POST", PathFor(0), buyer, Evidence(), 0));
    Check(concurrent.Count(r => r.GetValue<int>() == 200) == 1 && concurrent.All(r => r.GetValue<int>() is 200 or 400 or 409) && await db.Disputes.CountAsync(d => d.OrderId == orders[0].Id) == 1, "concurrent submission creates exactly one dispute");
    var opened = await Api("GET", PathFor(0), buyer); var disputeId = opened["id"]!.GetValue<int>();
    Check(opened["raisedByUserId"]!.GetValue<int>() == buyer.Id && opened["evidenceImages"]!.AsArray().Count == 2, "author comes from token; persisted evidence survives reload");
    await Api("GET", PathFor(0), seller); await Api("GET", PathFor(0), admin); await Api("GET", $"Orders/{orders[0].Id}", admin);
    await Api("GET", $"Orders/{orders[0].Id}", other, expected: 403);
    Check(true, "buyer/seller/admin read persisted dispute; admin can inspect actual order");
    var disputedOrder = await Api("GET", $"Orders/{orders[0].Id}", buyer);
    Check(disputedOrder["status"]!.GetValue<string>() == OrderStatus.Disputed && !disputedOrder["canOpenDispute"]!.GetValue<bool>(), "opening a dispute freezes order and disables repeated creation");
    await Api("POST", $"Orders/{orders[0].Id}/confirm-received", buyer, new { version = disputedOrder["version"]!.GetValue<string>() }, 409);
    Check(true, "pending dispute blocks normal receipt confirmation");
    await Api("GET", "Admin/disputes", buyer, expected: 403);
    await db.Users.Where(u => u.Id == admin.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.Role, "Banned"));
    await Api("GET", "Admin/disputes", admin, expected: 403);
    await db.Users.Where(u => u.Id == admin.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.Role, "Admin"));
    Check(true, "admin queue rejects non-admin and stale admin JWT");
    var queue = await Api("GET", "Admin/disputes?status=PENDING_REVIEW&page=1&pageSize=50", admin);
    Check(queue["items"]!.AsArray().Any(d => d!["id"]!.GetValue<int>() == disputeId), "admin queue is paginated and contains submitted dispute");
    foreach (var query in new[] { "page=0", "pageSize=51", "status=INVALID" }) await Api("GET", "Admin/disputes?" + query, admin, expected: 400);
    await Api("POST", $"Admin/disputes/{disputeId}/arbitrate", other, new { verdict = "REFUND_BUYER", adminVerdict = "Test" }, 403);
    await Api("POST", $"Admin/disputes/{disputeId}/arbitrate", admin, new { verdict = "WRONG", adminVerdict = "Test" }, 400);
    await Api("POST", $"Admin/disputes/{disputeId}/arbitrate", admin, new { verdict = "REFUND_BUYER", adminVerdict = " " }, 400);
    Check(true, "queue and arbitration validate filters, actor, verdict and explanation");
    await Api("POST", $"Admin/disputes/{disputeId}/arbitrate", admin, new { verdict = "REFUND_BUYER", adminVerdict = "Đã đối chiếu bằng chứng" });
    Check(await db.Orders.Where(o => o.Id == orders[0].Id).Select(o => o.Status).SingleAsync() == OrderStatus.Refunded && await db.EscrowTransactions.Where(e => e.OrderId == orders[0].Id).Select(e => e.Status).SingleAsync() == EscrowStatus.Refunded, "refund updates order and original escrow without adding funds");
    Check(await db.Products.Where(p => p.Id == products[0].Id).Select(p => p.Status).SingleAsync() == "AVAILABLE", "refund unlocks the correct product");
    await Api("POST", $"Admin/disputes/{disputeId}/arbitrate", admin, new { verdict = "RELEASE_SELLER", adminVerdict = "Second attempt" }, 409);
    Check((await Api("GET", PathFor(0), seller))["adminVerdict"]!.GetValue<string>() == "Đã đối chiếu bằng chứng", "result and explanation survive reload; second decision rejected");
    var releasedBeforeDispute = await Api("POST", PathFor(1), buyer, Evidence()); var releasedDisputeId = releasedBeforeDispute["id"]!.GetValue<int>();
    await Api("POST", $"Admin/disputes/{releasedDisputeId}/arbitrate", admin, new { verdict = "REFUND_BUYER", adminVerdict = "Trong hạn 24 giờ" });
    Check(await db.EscrowTransactions.Where(e => e.OrderId == orders[1].Id).Select(e => e.Status).SingleAsync() == EscrowStatus.Refunded, "post-completion refund reconciles the existing released escrow");
    var videoDispute = await Api("POST", PathFor(7), buyer, new { reason = "Có video", evidenceVideoUrl = "https://example.com/unboxing.mp4" }); var videoId = videoDispute["id"]!.GetValue<int>();
    var decisions = await Task.WhenAll(Api("POST", $"Admin/disputes/{videoId}/arbitrate", admin, new { verdict = "RELEASE_SELLER", adminVerdict = "Đã xem video" }, 0), Api("POST", $"Admin/disputes/{videoId}/arbitrate", admin, new { verdict = "RELEASE_SELLER", adminVerdict = "Đã xem video" }, 0));
    Check(decisions.Select(r => r.GetValue<int>()).Order().SequenceEqual(new[] { 200, 409 }), "concurrent arbitration applies one decision only");
    Check(await db.EscrowTransactions.CountAsync(e => e.OrderId == orders[7].Id) == 1 && await db.EscrowTransactions.Where(e => e.OrderId == orders[7].Id).Select(e => e.Status).SingleAsync() == EscrowStatus.Released && await db.Products.Where(p => p.Id == products[7].Id).Select(p => p.Status).SingleAsync() == "SOLD", "seller decision releases the original escrow once and marks correct product sold");
    Console.WriteLine($"Dispute HTTP checks passed: {checks}");
} finally {
    var ids = orders.Select(o => o.Id).ToArray(); var userIds = users.Select(u => u.Id).ToArray();
    await db.Products.Where(p => p.StoreId == store.Id).ExecuteUpdateAsync(s => s.SetProperty(p => p.ReservedOrderId, (int?)null));
    await db.Disputes.Where(d => ids.Contains(d.OrderId)).ExecuteDeleteAsync();
    await db.EscrowTransactions.Where(e => ids.Contains(e.OrderId)).ExecuteDeleteAsync(); await db.PaymentLogs.Where(p => ids.Contains(p.OrderId)).ExecuteDeleteAsync();
    await db.OrderItems.Where(i => ids.Contains(i.OrderId)).ExecuteDeleteAsync(); await db.Orders.Where(o => ids.Contains(o.Id)).ExecuteDeleteAsync();
    await db.Products.Where(p => p.StoreId == store.Id).ExecuteDeleteAsync(); await db.Stores.Where(s => s.Id == store.Id).ExecuteDeleteAsync();
    await db.Categories.Where(c => c.Slug == "dispute-" + stamp).ExecuteDeleteAsync(); await db.Users.Where(u => userIds.Contains(u.Id) && u.Email.EndsWith(stamp + "@example.com")).ExecuteDeleteAsync();
    Console.WriteLine("Temporary dispute fixtures cleaned; no external transfer/upload performed.");
}

