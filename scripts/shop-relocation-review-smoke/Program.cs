using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Security.Claims;
using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Headers;
using Microsoft.IdentityModel.Tokens;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging.Abstractions;
using Doosii.DAL.Data;
using Doosii.DAL.Models;
using Doosii.DAL.Models.Store;
using Doosii.BLL.Services;
using Doosii.BLL.DTOs;
using Doosii.BLL.Hubs;

using var config = JsonDocument.Parse(await File.ReadAllTextAsync("../BE/Doosii.API/appsettings.json"));
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString()).Options;
await using var db = new AppDbContext(options);
using var http = new HttpClient { BaseAddress = new Uri(Environment.GetEnvironmentVariable("RELOCATION_REVIEW_TEST_URL") ?? "http://localhost:5241/api/"), Timeout = TimeSpan.FromSeconds(45) };
var stamp = Guid.NewGuid().ToString("N");
User Make(string name, string role) => new() { Email = $"relocation-review-{name}-{stamp}@example.com", FullName = "Duyệt vị trí thử " + name, Role = role, PasswordHash = args.Contains("--ui") ? BCrypt.Net.BCrypt.HashPassword("RelocationReviewTest123!") : "unused" };
var seller = Make("seller", "Shopper"); var admin = Make("admin", "Admin"); var secondAdmin = Make("admin2", "Admin"); var users = new[] { seller, admin, secondAdmin };
var store = new Store { Owner = seller, Name = "Shop thử xét duyệt vị trí", Address = "Địa chỉ cũ thử", Latitude = 10.77, Longitude = 106.70, IsActive = true };
store.Locations.Add(new StoreLocation { Address = "Địa chỉ cũ thử", Latitude = 10.77, Longitude = 106.70 });
store.Locations.Add(new StoreLocation { Address = "Bản ghi phụ cũ", Latitude = 10.78, Longitude = 106.71 });
int checks = 0;
void Check(bool condition, string text) { if (!condition) throw new Exception("FAIL: " + text); checks++; Console.WriteLine("PASS: " + text); }
string Token(User user) { var jwt = config.RootElement.GetProperty("JwtSettings"); return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(jwt.GetProperty("Issuer").GetString(), jwt.GetProperty("Audience").GetString(), new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()), new Claim(ClaimTypes.Role, user.Role) }, expires: DateTime.UtcNow.AddMinutes(30), signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.GetProperty("SecretKey").GetString()!)), SecurityAlgorithms.HmacSha256))); }
async Task<(int Status, JsonNode Data)> Api(string method, string path, User? user = null, object? body = null, int expected = 200) {
 using var request = new HttpRequestMessage(new HttpMethod(method), path);
 if (user != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(user));
 if (body != null) request.Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
 using var response = await http.SendAsync(request); var raw = await response.Content.ReadAsStringAsync();
 if (expected != 0 && (int)response.StatusCode != expected) throw new Exception($"{method} {path}: expected {expected}, got {(int)response.StatusCode}: {raw}");
 var node = string.IsNullOrWhiteSpace(raw) ? new JsonObject() : JsonNode.Parse(raw)!;
 if ((int)response.StatusCode is 200 or 400 or 403 or 404 or 409) Check(node["success"]?.GetValue<bool>() == response.IsSuccessStatusCode, "response envelope " + (int)response.StatusCode);
 return ((int)response.StatusCode, node["data"]?.DeepClone() ?? new JsonObject());
}
object Verdict(Guid key, string decision = "APPROVE", string reason = " Đã đối chiếu vị trí ") => new { decision, reason, clientRequestId = key };
async Task<int> Create(double lat = 10.9, double lng = 106.8) => (await Api("POST", $"stores/{store.Id}/relocation-requests", seller, new { proposedAddress = "Địa chỉ đề xuất " + lat, proposedLatitude = lat, proposedLongitude = lng, reason = "Đổi mặt bằng", clientRequestId = Guid.NewGuid() })).Data["id"]!.GetValue<int>();
string Review(int id) => $"admin/shop-relocations/{id}/review";
async Task<int> Notices() => await db.Notifications.AsNoTracking().CountAsync(n => n.UserId == seller.Id && n.Type == "SHOP_RELOCATION");
async Task<Store> CurrentStore() => await db.Stores.AsNoTracking().Include(s => s.Locations).SingleAsync(s => s.Id == store.Id);
try {
 db.Users.AddRange(users); await db.SaveChangesAsync(); db.MerchantProfiles.Add(new MerchantProfile { UserId = seller.Id, KycStatus = "APPROVED" }); db.Stores.Add(store); await db.SaveChangesAsync();
 await Api("GET", "admin/shop-relocations", expected: 401); await Api("GET", "admin/shop-relocations", seller, expected: 403);
 await db.Users.Where(u => u.Id == admin.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.Role, "CasualUser")); await Api("GET", "admin/shop-relocations", admin, expected: 403); await db.Users.Where(u => u.Id == admin.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.Role, "Admin"));
 await Api("GET", "admin/shop-relocations?status=BOGUS", admin, expected: 400); await Api("GET", "admin/shop-relocations?page=0", admin, expected: 400);
 var id = await Create();
 await Api("GET", $"admin/shop-relocations/{id}", seller, expected: 403); await Api("POST", Review(id), seller, Verdict(Guid.NewGuid()), 403); await Api("GET", "admin/shop-relocations/2147483647", admin, expected: 404);
 var detail = (await Api("GET", $"admin/shop-relocations/{id}", admin)).Data;
 Check(detail["canApprove"]!.GetValue<bool>() && detail["request"]!["currentLatitude"]!.GetValue<double>() == 10.77, "admin receives old/proposed map positions and approval eligibility");
 var queue = (await Api("GET", "admin/shop-relocations?status=PENDING&pageSize=50", admin)).Data;
 Check(queue["items"]!.AsArray().Any(r => r!["request"]!["id"]!.GetValue<int>() == id), "pending queue contains new request");
 foreach (var bad in new object[] { Verdict(Guid.NewGuid(), "BOGUS"), Verdict(Guid.NewGuid(), "REJECT", " "), Verdict(Guid.NewGuid(), "APPROVE", new string('a', 1001)), Verdict(Guid.Empty), new { decision = "APPROVE", reason = "X", clientRequestId = Guid.NewGuid(), proposedLatitude = 20 } }) await Api("POST", Review(id), admin, bad, 400);
 var key = Guid.NewGuid(); var approved = (await Api("POST", Review(id), admin, Verdict(key))).Data;
 Check(approved["request"]!["status"]!.GetValue<string>() == "APPROVED" && approved["request"]!["reviewedByUserId"]!.GetValue<int>() == admin.Id && approved["request"]!["reviewedByName"]!.GetValue<string>() == admin.FullName && approved["request"]!["reviewReason"]!.GetValue<string>() == "Đã đối chiếu vị trí" && approved["request"]!["reviewedAt"]!.GetValue<string>().EndsWith("Z"), "approval records reviewer ID/name, trimmed reason, UTC time and outcome");
 var moved = await CurrentStore(); Check(moved.Latitude == 10.9 && moved.Longitude == 106.8 && moved.Locations.Count == 2 && moved.Locations.All(l => l.Latitude == 10.9 && l.Longitude == 106.8 && l.Address == moved.Address), "approval synchronizes Store and all existing map rows");
 Check(await Notices() == 1, "one durable owner notification saved");
 var notices = (await Api("GET", "Notifications", seller)).Data; Check(notices.AsArray().Any(n => n!["type"]!.GetValue<string>() == "SHOP_RELOCATION" && n["targetUrl"]!.GetValue<string>() == "/shop-management/address-change"), "owner notification API exposes result and valid FE target");
 var mine = (await Api("GET", $"stores/{store.Id}/relocation-requests", seller)).Data; Check(mine["items"]![0]!["reviewReason"]!.GetValue<string>() == "Đã đối chiếu vị trí", "owner history includes review details");
 var publicShop = (await Api("GET", $"stores/{store.Id}")).Data; Check(publicShop["latitude"]!.GetValue<double>() == 10.9, "public shop immediately uses approved location");
 var oldMap = (await Api("GET", "map/nearby-stores?lat=10.77&lng=106.70&radiusKm=1&pageSize=50")).Data; Check(!oldMap["items"]!.AsArray().Any(n => (n?["id"] ?? n?["storeId"])?.GetValue<int>() == store.Id), "old map vicinity no longer finds moved shop");
 var newMap = (await Api("GET", "map/nearby-stores?lat=10.9&lng=106.8&radiusKm=1&pageSize=50")).Data; Check(newMap["items"]!.AsArray().Any(n => (n?["id"] ?? n?["storeId"])?.GetValue<int>() == store.Id), "new map vicinity finds moved shop");
 await Api("POST", Review(id), admin, Verdict(key)); Check(await Notices() == 1, "approval retry does not duplicate notification");
 await Api("POST", Review(id), secondAdmin, Verdict(Guid.NewGuid(), "REJECT"), 409); await Api("POST", Review(id), admin, Verdict(key, "APPROVE", "Changed"), 409);
 await Api("POST", $"stores/{store.Id}/relocation-requests/{id}/cancel", seller, new {}, 409);
 var rejectedId = await Create(11, 107); await Api("POST", Review(rejectedId), admin, Verdict(Guid.NewGuid(), "REJECT", "Chưa xác minh được vị trí"));
 Check((await CurrentStore()).Latitude == 10.9 && await Notices() == 2, "rejection keeps old location and notifies owner");
 var cancelledId = await Create(11, 107); await Api("POST", $"stores/{store.Id}/relocation-requests/{cancelledId}/cancel", seller, new {}); await Api("POST", Review(cancelledId), admin, Verdict(Guid.NewGuid()), 409); Check(await Notices() == 2, "cancelled request cannot be reviewed or notify owner");
 var raceId = await Create(11, 107); var race = await Task.WhenAll(Api("POST", Review(raceId), admin, Verdict(Guid.NewGuid()), 0), Api("POST", $"stores/{store.Id}/relocation-requests/{raceId}/cancel", seller, new {}, 0));
 var raceRow = await db.ShopRelocationRequests.AsNoTracking().SingleAsync(r => r.Id == raceId);
 Check(race.Count(r => r.Status == 200) == 1 && race.Count(r => r.Status == 409) == 1 && (raceRow.Status == "APPROVED" ? (await CurrentStore()).Latitude == 11 && await Notices() == 3 : (await CurrentStore()).Latitude == 10.9 && await Notices() == 2), "review versus owner cancel has one consistent winner");
 var dualId = await Create(11.1, 107.1); var beforeDual = await Notices();
 var dual = await Task.WhenAll(Api("POST", Review(dualId), admin, Verdict(Guid.NewGuid()), 0), Api("POST", Review(dualId), secondAdmin, Verdict(Guid.NewGuid(), "REJECT"), 0));
 Check(dual.Count(r => r.Status == 200) == 1 && dual.Count(r => r.Status == 409) == 1 && await Notices() == beforeDual + 1, "two admins resolve only once with one notification");
 var blockedId = await Create(11.2, 107.2); await db.Stores.Where(s => s.Id == store.Id).ExecuteUpdateAsync(s => s.SetProperty(s => s.Address, "Out-of-band changed")); await Api("POST", Review(blockedId), admin, Verdict(Guid.NewGuid()), 409); await Api("POST", Review(blockedId), admin, Verdict(Guid.NewGuid(), "REJECT", "Địa chỉ đã thay đổi"));
 var inactiveId = await Create(11.2, 107.2); await db.Stores.Where(s => s.Id == store.Id).ExecuteUpdateAsync(s => s.SetProperty(s => s.IsActive, false)); await Api("POST", Review(inactiveId), admin, Verdict(Guid.NewGuid()), 409); await Api("POST", Review(inactiveId), admin, Verdict(Guid.NewGuid(), "REJECT")); await db.Stores.Where(s => s.Id == store.Id).ExecuteUpdateAsync(s => s.SetProperty(s => s.IsActive, true));
 var failId = await Create(11.3, 107.3); var beforeFailure = await CurrentStore(); var noticeCount = await Notices();
 await using (var failing = new FailingSaveContext(options)) {
  var service = new ShopRelocationService(failing, new ThrowingHub(), NullLogger<ShopRelocationService>.Instance);
  try { await service.ReviewAsync(admin.Id, failId, new ReviewShopRelocationRequest { Decision = "APPROVE", Reason = "Fault test", ClientRequestId = Guid.NewGuid() }); throw new Exception("Fault not triggered"); } catch (InjectedFailure) { }
 }
 var afterFailure = await CurrentStore(); var failRow = await db.ShopRelocationRequests.AsNoTracking().SingleAsync(r => r.Id == failId);
 Check(failRow.Status == "PENDING" && failRow.ReviewedAt == null && afterFailure.Latitude == beforeFailure.Latitude && afterFailure.Address == beforeFailure.Address && afterFailure.Locations.All(l => l.Latitude == beforeFailure.Locations.First().Latitude) && await Notices() == noticeCount, "save failure after SQL writes rolls back verdict, locations and notification together");
 await using (var direct = new AppDbContext(options)) {
  var service = new ShopRelocationService(direct, new ThrowingHub(), NullLogger<ShopRelocationService>.Instance);
  await service.ReviewAsync(admin.Id, failId, new ReviewShopRelocationRequest { Decision = "APPROVE", Reason = "Push failure test", ClientRequestId = Guid.NewGuid() });
 }
 Check((await CurrentStore()).Latitude == 11.3 && await Notices() == noticeCount + 1, "realtime push failure preserves committed verdict and durable owner notification");
 // Replaying the first old approval must not move the shop backwards after later relocations.
 await Api("POST", Review(id), admin, Verdict(key)); Check((await CurrentStore()).Latitude == 11.3, "old approval retry never reapplies obsolete coordinates");
 await db.StoreLocations.Where(l => l.StoreId == store.Id).ExecuteDeleteAsync(); var noLocationId = await Create(11.4, 107.4);
 await Api("POST", Review(noLocationId), admin, Verdict(key), 409); Check((await db.ShopRelocationRequests.AsNoTracking().SingleAsync(r => r.Id == noLocationId)).Status == "PENDING", "review UUID reused on another request rolls back entire approval");
 await Api("POST", Review(noLocationId), admin, Verdict(Guid.NewGuid())); Check((await CurrentStore()).Locations.Single().Latitude == 11.4, "approval creates map location when absent");
 var final = await Api("GET", "admin/shop-relocations?status=APPROVED&pageSize=50", admin); Check(final.Data["items"]!.AsArray().All(n => n!["request"]!["status"]!.GetValue<string>() == "APPROVED"), "status filter returns matching reviewed records");
 Console.WriteLine($"Admin relocation checks passed: {checks}");
 if (args.Contains("--ui")) {
  var uiId = await Create(10.81, 106.72);
  await File.WriteAllTextAsync(".codex-tmp/relocation-review-ui.json", JsonSerializer.Serialize(new { adminEmail = admin.Email, sellerEmail = seller.Email, password = "RelocationReviewTest123!", requestId = uiId, storeId = store.Id }));
  Console.WriteLine("UI fixture ready. Press Enter to clean up."); await Task.Run(() => Console.ReadLine());
 }
} finally {
 var ids = users.Select(u => u.Id).ToArray();
 await db.Notifications.Where(n => ids.Contains(n.UserId)).ExecuteDeleteAsync(); await db.RefreshTokens.Where(t => ids.Contains(t.UserId)).ExecuteDeleteAsync();
 await db.ShopRelocationRequests.Where(r => r.StoreId == store.Id).ExecuteDeleteAsync(); await db.StoreLocations.Where(l => l.StoreId == store.Id).ExecuteDeleteAsync();
 await db.Stores.Where(s => s.Id == store.Id && ids.Contains(s.OwnerId)).ExecuteDeleteAsync(); await db.MerchantProfiles.Where(p => ids.Contains(p.UserId)).ExecuteDeleteAsync();
 await db.Users.Where(u => ids.Contains(u.Id) && u.Email.EndsWith(stamp + "@example.com")).ExecuteDeleteAsync(); Console.WriteLine("Temporary admin relocation fixtures cleaned.");
}

sealed class InjectedFailure : Exception { }
sealed class FailingSaveContext(DbContextOptions<AppDbContext> options) : AppDbContext(options) {
 public override async Task<int> SaveChangesAsync(CancellationToken ct = default) { var result = await base.SaveChangesAsync(ct); throw new InjectedFailure(); }
}
sealed class ThrowingProxy : IClientProxy { public Task SendCoreAsync(string method, object?[] args, CancellationToken ct = default) => Task.FromException(new IOException("Injected push unavailable")); }
sealed class ThrowingClients : IHubClients {
 private readonly IClientProxy proxy = new ThrowingProxy();
 public IClientProxy All => proxy;
 public IClientProxy AllExcept(IReadOnlyList<string> ids) => proxy;
 public IClientProxy Client(string id) => proxy;
 public IClientProxy Clients(IReadOnlyList<string> ids) => proxy;
 public IClientProxy Group(string name) => proxy;
 public IClientProxy GroupExcept(string name, IReadOnlyList<string> ids) => proxy;
 public IClientProxy Groups(IReadOnlyList<string> names) => proxy;
 public IClientProxy User(string id) => proxy;
 public IClientProxy Users(IReadOnlyList<string> ids) => proxy;
}
sealed class NoGroups : IGroupManager {
 public Task AddToGroupAsync(string connection, string group, CancellationToken ct = default) => Task.CompletedTask;
 public Task RemoveFromGroupAsync(string connection, string group, CancellationToken ct = default) => Task.CompletedTask;
}
sealed class ThrowingHub : IHubContext<NotificationHub> { public IHubClients Clients { get; } = new ThrowingClients(); public IGroupManager Groups { get; } = new NoGroups(); }
