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
User MakeUser(string name, string role) => new() { Email = $"wallet-smoke-{name}-{stamp}@example.com", FullName = "Ví test " + name, Role = role, PasswordHash = args.Contains("--ui") ? BCrypt.Net.BCrypt.HashPassword("WalletTest123!") : "unused-test-only" };
var buyer = MakeUser("buyer", "CasualUser"); var seller = MakeUser("seller", "Shopper"); var other = MakeUser("other", "Shopper"); var admin = MakeUser("admin", "Admin");
var users = new[] { buyer, seller, other, admin }; var orders = new List<Order>(); var checks = 0;
var store = new Store { Owner = seller, Name = "Shop ví thử", IsActive = false };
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
object Body(Guid id, decimal amount = 50000m) => new { bankName = "Ngân hàng thử", accountNumber = "0001234567", accountHolder = "NGUOI THU", amount, clientRequestId = id };
string Process(int id) => $"Admin/withdrawals/{id}/process";
async Task<JsonNode> Wallet() => await Api("GET", "seller/wallet", seller);
try {
    db.Users.AddRange(users); await db.SaveChangesAsync(); db.Stores.Add(store); await db.SaveChangesAsync();
    for (var i = 0; i < 7; i++) {
        var order = new Order { BuyerId = buyer.Id, SellerId = seller.Id, ProductPrice = 100000, ShippingFee = 20000, EscrowFee = 2500, TotalAmount = 122500,
            Status = i == 4 ? OrderStatus.Disputed : OrderStatus.CompletedReleased,
            CompletedAt = i == 2 ? DateTime.UtcNow.AddHours(-1) : i == 3 ? null : DateTime.UtcNow.AddDays(-3), ReceiverName = "Test", ReceiverPhone = "0901234567", ShippingAddress = "Địa chỉ thử" };
        if (i != 5) order.EscrowTransactions.Add(new EscrowTransaction { Amount = i == 6 ? 1 : 122500, Status = i == 4 ? EscrowStatus.Holding : EscrowStatus.Released });
        orders.Add(order); db.Orders.Add(order);
    }
    await db.SaveChangesAsync();
    if (args.Contains("--ui")) {
        if (args.Contains("--admin")) { db.WithdrawalRequests.Add(new WithdrawalRequest { UserId = seller.Id, BankName = "Ngân hàng giả lập B10.2", AccountNumber = "0001234567", AccountHolder = "NGUOI THU", Amount = 50000, ClientRequestId = Guid.NewGuid(), Status = WithdrawalStatus.Pending }); await db.SaveChangesAsync(); }
        await File.WriteAllTextAsync(".codex-tmp/wallet-ui.json", JsonSerializer.Serialize(new { sellerEmail = seller.Email, adminEmail = admin.Email, password = "WalletTest123!" }));
        Console.WriteLine("UI fixture ready. Press Enter to clean up."); await Task.Run(() => Console.ReadLine()); return;
    }
    await Api("GET", "seller/wallet", expected: 401); await Api("POST", "seller/wallet/withdraw", body: Body(Guid.NewGuid()), expected: 401);
    await Api("GET", "seller/wallet", buyer, expected: 403); await Api("GET", "seller/wallet/withdrawals", buyer, expected: 403);
    await Api("POST", "seller/wallet/withdraw", buyer, Body(Guid.NewGuid()), 403);
    Check(true, "guest and current non-Shopper cannot read/write seller wallet");
    var wallet = await Wallet();
    Check(wallet["availableBalance"]!.GetValue<decimal>() == 235000 && wallet["pendingReleaseBalance"]!.GetValue<decimal>() == 470000 && wallet["escrowHoldingBalance"]!.GetValue<decimal>() == 117500, "only mature released orders are spendable; disputed, recent, unknown date and missing/mismatched escrow are held");
    Check((await Api("GET", "seller/wallet", other))["availableBalance"]!.GetValue<decimal>() == 0, "wallet is scoped to token owner");
    await Api("POST", "seller/wallet/withdraw", seller, Body(Guid.NewGuid(), 49999), 400);
    await Api("POST", "seller/wallet/withdraw", seller, Body(Guid.NewGuid(), 50000.5m), 400);
    await Api("POST", "seller/wallet/withdraw", seller, Body(Guid.Empty), 400);
    await Api("POST", "seller/wallet/withdraw", seller, new { bankName = " ", accountNumber = "abc", accountHolder = " ", amount = 50000, clientRequestId = Guid.NewGuid() }, 400);
    await Api("POST", "seller/wallet/withdraw", seller, Body(Guid.NewGuid(), 235001), 409);
    Check(true, "amount, bank fields, request ID and insufficient funds rejected without writing");
    var key = Guid.NewGuid();
    var created = await Task.WhenAll(Api("POST", "seller/wallet/withdraw", seller, Body(key)), Api("POST", "seller/wallet/withdraw", seller, Body(key)));
    var id = created[0]["id"]!.GetValue<int>();
    Check(created[1]["id"]!.GetValue<int>() == id && await db.WithdrawalRequests.CountAsync(w => w.UserId == seller.Id) == 1, "concurrent identical submission replays one request ID");
    await Api("POST", "seller/wallet/withdraw", seller, Body(key, 60000), 409);
    await Api("POST", "seller/wallet/withdraw", seller, Body(Guid.NewGuid()), 409);
    Check((await Wallet())["availableBalance"]!.GetValue<decimal>() == 185000, "pending request reserves balance and blocks other pending requests");
    var history = await Api("GET", "seller/wallet/withdrawals", seller);
    Check(history.AsArray().Count == 1 && history[0]!["accountNumber"]!.GetValue<string>() == "0001234567" && (await Api("GET", "seller/wallet/withdrawals", other)).AsArray().Count == 0, "history persists leading-zero account and remains private");
    await Api("GET", "Admin/withdrawals", seller, expected: 403);
    await Api("POST", Process(id), seller, new { isApproved = false, adminNote = "Test" }, 403);
    await db.Users.Where(u => u.Id == admin.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.Role, "CasualUser"));
    await Api("GET", "Admin/withdrawals", admin, expected: 403); await Api("POST", Process(id), admin, new { isApproved = true, adminNote = "Test" }, 403);
    await db.Users.Where(u => u.Id == admin.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.Role, "Admin"));
    Check(true, "admin operations enforce current database role, not stale JWT alone");
    foreach (var query in new[] { "status=INVALID", "page=0", "pageSize=51" }) await Api("GET", "Admin/withdrawals?" + query, admin, expected: 400);
    var queue = await Api("GET", "Admin/withdrawals?status=PENDING&page=1&pageSize=50", admin);
    Check(queue["items"]!.AsArray().Any(w => w!["id"]!.GetValue<int>() == id), "admin queue validates filters and paginates submitted requests");
    await Api("POST", Process(id), admin, new { adminNote = "Test" }, 400);
    await Api("POST", Process(id), admin, new { isApproved = false, adminNote = " " }, 400);
    await Api("POST", Process(2147483647), admin, new { isApproved = true, adminNote = "Test" }, 404);
    var decisions = await Task.WhenAll(Api("POST", Process(id), admin, new { isApproved = false, adminNote = "Kiểm thử từ chối" }, 0), Api("POST", Process(id), admin, new { isApproved = true, adminNote = "Kiểm thử duyệt" }, 0));
    Check(decisions.Select(r => r.GetValue<int>()).Order().SequenceEqual(new[] {200,409}), "concurrent opposite decisions apply once");
    var final = await db.WithdrawalRequests.AsNoTracking().SingleAsync(w => w.Id == id);
    if (final.Status == WithdrawalStatus.Approved) {
        var second = await Api("POST", "seller/wallet/withdraw", seller, Body(Guid.NewGuid()));
        await Api("POST", Process(second["id"]!.GetValue<int>()), admin, new { isApproved = false, adminNote = "Từ chối thử" });
        Check((await Wallet())["availableBalance"]!.GetValue<decimal>() == 185000, "rejection removes reservation without crediting approved requests");
    } else Check((await Wallet())["availableBalance"]!.GetValue<decimal>() == 235000, "rejection restores reserved balance once");
    Check((await Api("POST", "seller/wallet/withdraw", seller, Body(key)))["id"]!.GetValue<int>() == id, "retry after terminal processing returns original request without new reservation");
    var distinct = await Task.WhenAll(Api("POST", "seller/wallet/withdraw", seller, Body(Guid.NewGuid()), 0), Api("POST", "seller/wallet/withdraw", seller, Body(Guid.NewGuid()), 0));
    Check(distinct.Select(r => r.GetValue<int>()).Order().SequenceEqual(new[] {200,409}), "concurrent different request IDs cannot open two pending withdrawals");
    var outstanding = await db.WithdrawalRequests.AsNoTracking().SingleAsync(w => w.UserId == seller.Id && w.Status == WithdrawalStatus.Pending);
    await Api("POST", Process(outstanding.Id), admin, new { isApproved = false, adminNote = "Dọn yêu cầu thử đồng thời" });
    var deficitRequest = await Api("POST", "seller/wallet/withdraw", seller, Body(Guid.NewGuid(), 150000)); var deficitId = deficitRequest["id"]!.GetValue<int>();
    await db.Orders.Where(o => o.Id == orders[0].Id || o.Id == orders[1].Id).ExecuteUpdateAsync(s => s.SetProperty(o => o.Status, OrderStatus.Refunded));
    await Api("POST", Process(deficitId), admin, new { isApproved = true, adminNote = "Không đủ tiền" }, 409);
    await Api("POST", Process(deficitId), admin, new { isApproved = false, adminNote = "Đối soát số dư" });
    Check(true, "approval rechecks deficit and rejection remains possible for reconciliation");
    await db.Users.Where(u => u.Id == seller.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.Role, "Banned"));
    await Api("GET", "seller/wallet", seller, expected: 403); await Api("POST", "seller/wallet/withdraw", seller, Body(Guid.NewGuid()), 403);
    Check(true, "banned seller cannot use wallet with existing token");
    Console.WriteLine($"Wallet HTTP checks passed: {checks}");
} finally {
    var ids = orders.Select(o => o.Id).ToArray(); var userIds = users.Select(u => u.Id).ToArray();
    await db.WithdrawalRequests.Where(w => userIds.Contains(w.UserId)).ExecuteDeleteAsync();
    await db.EscrowTransactions.Where(e => ids.Contains(e.OrderId)).ExecuteDeleteAsync(); await db.Orders.Where(o => ids.Contains(o.Id)).ExecuteDeleteAsync();
    await db.BaleAnnouncements.Where(b => b.StoreId == store.Id).ExecuteDeleteAsync(); await db.Stores.Where(s => s.Id == store.Id).ExecuteDeleteAsync();
    await db.Users.Where(u => userIds.Contains(u.Id) && u.Email.EndsWith(stamp + "@example.com")).ExecuteDeleteAsync();
    Console.WriteLine("Temporary wallet fixtures cleaned; no bank transfer performed.");
}
