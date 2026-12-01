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

using var config = JsonDocument.Parse(await File.ReadAllTextAsync("../BE/Doosii.API/appsettings.json"));
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString()).Options;
await using var db = new AppDbContext(options);
using var http = new HttpClient { BaseAddress = new Uri("http://localhost:5241/api/"), Timeout = TimeSpan.FromSeconds(45) };
var stamp = Guid.NewGuid().ToString("N");
User MakeUser(string name, string role) => new() { Email = $"relocation-{name}-{stamp}@example.com", FullName = "Đổi vị trí thử " + name, Role = role, PasswordHash = args.Contains("--ui") ? BCrypt.Net.BCrypt.HashPassword("RelocationTest123!") : "unused" };
var seller = MakeUser("seller", "Shopper"); var other = MakeUser("other", "Shopper"); var admin = MakeUser("admin", "Admin");
var users = new[] { seller, other, admin };
var store = new Store { Owner = seller, Name = "Shop thử đổi vị trí", Address = "Địa chỉ hiện tại thử", Latitude = 10.77, Longitude = 106.70, IsActive = true };
store.Locations.Add(new StoreLocation { Address = "Chi nhánh hiện tại thử", Latitude = 10.771, Longitude = 106.701 });
var checks = 0;
void Check(bool condition, string label) { if (!condition) throw new Exception("FAIL: " + label); checks++; Console.WriteLine("PASS: " + label); }
string Token(User user) {
 var jwt = config.RootElement.GetProperty("JwtSettings");
 return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(jwt.GetProperty("Issuer").GetString(), jwt.GetProperty("Audience").GetString(), new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()), new Claim(ClaimTypes.Role, user.Role) }, expires: DateTime.UtcNow.AddMinutes(30), signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.GetProperty("SecretKey").GetString()!)), SecurityAlgorithms.HmacSha256)));
}
async Task<(int Status, JsonNode Data)> Api(string method, string path, User? user = null, object? body = null, int expected = 200) {
 using var request = new HttpRequestMessage(new HttpMethod(method), path);
 if (user != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(user));
 if (body != null) request.Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
 using var response = await http.SendAsync(request); var raw = await response.Content.ReadAsStringAsync();
 if (expected != 0 && (int)response.StatusCode != expected) throw new Exception($"{method} {path}: expected {expected}, got {(int)response.StatusCode}: {raw}");
 var node = string.IsNullOrWhiteSpace(raw) ? new JsonObject() : JsonNode.Parse(raw)!;
 if ((int)response.StatusCode is 200 or 400 or 403 or 404 or 409) Check(node["success"]?.GetValue<bool>() == response.IsSuccessStatusCode, "unified response " + (int)response.StatusCode);
 return ((int)response.StatusCode, node["data"]?.DeepClone() ?? new JsonObject());
}
object Payload(Guid key, string address = " Địa chỉ đề xuất thử ") => new { proposedAddress = address, proposedLatitude = 10.90, proposedLongitude = 106.80, reason = " Chuyển mặt bằng ", clientRequestId = key };
try {
 db.Users.AddRange(users); await db.SaveChangesAsync();
 db.MerchantProfiles.Add(new MerchantProfile { UserId = seller.Id, KycStatus = "APPROVED" }); db.Stores.Add(store); await db.SaveChangesAsync();
 var path = $"stores/{store.Id}/relocation-requests";
 await Api("GET", path, expected: 401); await Api("GET", path, other, expected: 403); await Api("POST", path, other, Payload(Guid.NewGuid()), 403); await Api("GET", path, admin, expected: 403);
 var empty = (await Api("GET", path, seller)).Data; Check(empty["totalCount"]!.GetValue<int>() == 0 && empty["pendingRequest"] == null, "empty history has no pending request");
 await Api("GET", path + "?page=0", seller, expected: 400);
 foreach (var body in new object[] {
  new { proposedAddress = " ", proposedLatitude = 10.9, proposedLongitude = 106.8, reason = "Test", clientRequestId = Guid.NewGuid() },
  new { proposedAddress = "New", proposedLongitude = 106.8, reason = "Test", clientRequestId = Guid.NewGuid() },
  new { proposedAddress = "New", proposedLatitude = 91, proposedLongitude = 106.8, reason = "Test", clientRequestId = Guid.NewGuid() },
  new { proposedAddress = "New", proposedLatitude = 10.9, proposedLongitude = 106.8, reason = " ", clientRequestId = Guid.NewGuid() },
  new { proposedAddress = "New", proposedLatitude = 10.9, proposedLongitude = 106.8, reason = "Test", clientRequestId = Guid.Empty },
  new { proposedAddress = "New", proposedLatitude = 10.9, proposedLongitude = 106.8, reason = "Test", clientRequestId = Guid.NewGuid(), status = "APPROVED" },
  new { proposedAddress = "New", proposedLatitude = 10.9, proposedLongitude = 106.8, reason = "Test", clientRequestId = Guid.NewGuid(), currentAddress = "Forged" },
  new { proposedAddress = "Old", proposedLatitude = 10.77, proposedLongitude = 106.70, reason = "Test", clientRequestId = Guid.NewGuid() },
 }) await Api("POST", path, seller, body, 400);
 await db.Users.Where(u => u.Id == seller.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.Role, "Banned"));
 await Api("POST", path, seller, Payload(Guid.NewGuid()), 403);
 await db.Users.Where(u => u.Id == seller.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.Role, "Shopper"));
 await db.MerchantProfiles.Where(p => p.UserId == seller.Id).ExecuteUpdateAsync(s => s.SetProperty(p => p.KycStatus, "PENDING")); await Api("POST", path, seller, Payload(Guid.NewGuid()), 403);
 await db.MerchantProfiles.Where(p => p.UserId == seller.Id).ExecuteUpdateAsync(s => s.SetProperty(p => p.KycStatus, "APPROVED"));
 var key = Guid.NewGuid(); var first = (await Api("POST", path, seller, Payload(key))).Data; var id = first["id"]!.GetValue<int>();
 Check(first["status"]!.GetValue<string>() == "PENDING" && first["proposedAddress"]!.GetValue<string>() == "Địa chỉ đề xuất thử" && first["currentAddress"]!.GetValue<string>() == store.Address && first["currentLatitude"]!.GetValue<double>() == store.Latitude, "server records pending, trims values and snapshots current location");
 Check(first["createdAt"]!.GetValue<string>().EndsWith("Z"), "response timestamp is UTC");
 var same = (await Api("POST", path, seller, Payload(key))).Data; Check(same["id"]!.GetValue<int>() == id, "network retry returns same request");
 await Api("POST", path, seller, Payload(key, "Different"), 409); await Api("POST", path, seller, Payload(Guid.NewGuid()), 409);
 var list = (await Api("GET", path, seller)).Data; Check(list["pendingRequest"]!["id"]!.GetValue<int>() == id, "reload returns pending request");
 var detail = (await Api("GET", $"stores/{store.Id}")).Data; Check(detail["address"]!.GetValue<string>() == store.Address && detail["latitude"]!.GetValue<double>() == 10.77, "public shop still uses current location while pending");
 var nearby = (await Api("GET", "map/nearby-stores?lat=10.77&lng=106.70&radiusKm=5&pageSize=50")).Data;
 Check(nearby["items"]!.AsArray().Any(n => (n?["id"] ?? n?["storeId"])?.GetValue<int>() == store.Id), "map still discovers shop at old location");
 await Api("POST", path + $"/{id}/cancel", other, new {}, 403); await Api("POST", path + "/2147483647/cancel", seller, new {}, 404);
 var cancel = (await Api("POST", path + $"/{id}/cancel", seller, new {})).Data; Check(cancel["status"]!.GetValue<string>() == "CANCELLED" && cancel["cancelledAt"] != null, "owner can cancel pending request");
 var recancel = (await Api("POST", path + $"/{id}/cancel", seller, new {})).Data; Check(recancel["cancelledAt"]!.ToJsonString() == cancel["cancelledAt"]!.ToJsonString(), "cancel retry is idempotent");
 Check((await Api("POST", path, seller, Payload(key))).Data["status"]!.GetValue<string>() == "CANCELLED", "retry does not resurrect a cancelled request");
 var concurrentKey = Guid.NewGuid(); var sameTasks = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => Api("POST", path, seller, Payload(concurrentKey))));
 Check(sameTasks.Select(r => r.Data["id"]!.GetValue<int>()).Distinct().Count() == 1, "concurrent identical retries create one row");
 var concurrentId = sameTasks[0].Data["id"]!.GetValue<int>(); await Api("POST", path + $"/{concurrentId}/cancel", seller, new {});
 var differentTasks = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => Api("POST", path, seller, Payload(Guid.NewGuid()), 0)));
 Check(differentTasks.Count(r => r.Status == 200) == 1 && differentTasks.Count(r => r.Status == 409) == 2, "concurrent different requests allow exactly one pending");
 var pendingId = differentTasks.Single(r => r.Status == 200).Data["id"]!.GetValue<int>();
 Check(await db.ShopRelocationRequests.AsNoTracking().CountAsync(r => r.StoreId == store.Id && r.Status == "PENDING") == 1, "database contains exactly one pending request");
 var laterPage = (await Api("GET", path + "?page=2&pageSize=1", seller)).Data; Check(laterPage["pendingRequest"]!["id"]!.GetValue<int>() == pendingId && laterPage["items"]!.AsArray().Count == 1, "pending request remains visible on later history pages");
 await db.ShopRelocationRequests.Where(r => r.Id == pendingId).ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, "APPROVED")); await Api("POST", path + $"/{pendingId}/cancel", seller, new {}, 409);
 var snapshot = await db.Stores.AsNoTracking().Include(s => s.Locations).SingleAsync(s => s.Id == store.Id);
 Check(snapshot.Address == store.Address && snapshot.Latitude == 10.77 && snapshot.Longitude == 106.70 && snapshot.Locations.Single().Latitude == 10.771 && snapshot.Locations.Single().Address == "Chi nhánh hiện tại thử", "create and cancel leave both store and map location rows unchanged");
 Console.WriteLine($"Relocation HTTP checks passed: {checks}");
 if (args.Contains("--ui")) {
  await File.WriteAllTextAsync(".codex-tmp/relocation-ui.json", JsonSerializer.Serialize(new { email = seller.Email, password = "RelocationTest123!", storeId = store.Id }));
  Console.WriteLine("UI fixture ready. Press Enter to clean up."); await Task.Run(() => Console.ReadLine());
 }
} finally {
 var ids = users.Select(u => u.Id).ToArray();
 await db.ShopRelocationRequests.Where(r => r.StoreId == store.Id).ExecuteDeleteAsync();
 await db.StoreLocations.Where(l => l.StoreId == store.Id).ExecuteDeleteAsync();
 await db.Stores.Where(s => s.Id == store.Id && ids.Contains(s.OwnerId)).ExecuteDeleteAsync();
 await db.MerchantProfiles.Where(p => ids.Contains(p.UserId)).ExecuteDeleteAsync();
 await db.Users.Where(u => ids.Contains(u.Id) && u.Email.EndsWith(stamp + "@example.com")).ExecuteDeleteAsync();
 Console.WriteLine("Temporary relocation fixtures cleaned.");
}
