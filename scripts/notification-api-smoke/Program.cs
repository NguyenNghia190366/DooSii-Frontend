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
using Doosii.DAL.Models.Notification;

using var config = JsonDocument.Parse(await File.ReadAllTextAsync("../BE/Doosii.API/appsettings.json"));
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString()).Options;
await using var db = new AppDbContext(options);
using var http = new HttpClient { BaseAddress = new Uri("http://localhost:5173/api/"), Timeout = TimeSpan.FromSeconds(45) };
var stamp = Guid.NewGuid().ToString("N");
const string password = "NotificationTest123!";
var owner = new User { Email = $"notification-{stamp}@example.com", FullName = "Người dùng kiểm thử thông báo", Role = "CasualUser", PasswordHash = BCrypt.Net.BCrypt.HashPassword(password) };
var other = new User { Email = $"notification-other-{stamp}@example.com", FullName = "Người dùng khác", Role = "CasualUser", PasswordHash = "unused-test-only" };
var items = new List<Notification>(); var checks = 0;
void Check(bool condition, string label) { if (!condition) throw new Exception("FAIL: " + label); checks++; Console.WriteLine("PASS: " + label); }
string Token(User user) {
  var jwt = config.RootElement.GetProperty("JwtSettings");
  return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(jwt.GetProperty("Issuer").GetString(), jwt.GetProperty("Audience").GetString(),
    new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()), new Claim(ClaimTypes.Role, user.Role) }, expires: DateTime.UtcNow.AddMinutes(30),
    signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.GetProperty("SecretKey").GetString()!)), SecurityAlgorithms.HmacSha256)));
}
async Task<JsonNode> Api(string method, string url, User? user = null, int expected = 200) {
  using var request = new HttpRequestMessage(new HttpMethod(method), url);
  if (user != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(user));
  using var response = await http.SendAsync(request); var raw = await response.Content.ReadAsStringAsync();
  if ((int)response.StatusCode != expected) throw new Exception($"Expected {expected}, got {(int)response.StatusCode}: {url}: {raw}");
  return string.IsNullOrWhiteSpace(raw) ? new JsonObject() : JsonNode.Parse(raw)!["data"]?.DeepClone() ?? new JsonObject();
}
try {
  db.Users.AddRange(owner, other); await db.SaveChangesAsync();
  var created = DateTime.UtcNow;
  for (var i = 0; i < 55; i++) items.Add(new Notification { UserId = owner.Id, Title = $"Thông báo kiểm thử {i + 1}", Message = "Thông báo từ API; nhấn để mở hồ sơ của bạn.", CreatedAt = created, TargetUrl = i == 54 ? "/user-profile" : null });
  items.Add(new Notification { UserId = owner.Id, Title = "Thông báo đã đọc", Message = "Mục cũ", CreatedAt = created, IsRead = true });
  db.Notifications.AddRange(items);
  var foreign = new Notification { UserId = other.Id, Title = "Riêng tư tài khoản khác", Message = "Không được xem", CreatedAt = created };
  db.Notifications.Add(foreign); await db.SaveChangesAsync();
  foreach (var endpoint in new[] { ("GET", "Notifications"), ("GET", "Notifications/unread-count"), ("PUT", $"Notifications/{items[0].Id}/read"), ("PUT", "Notifications/read-all") }) await Api(endpoint.Item1, endpoint.Item2, expected: 401);
  Check(true, "all notification endpoints require authentication");
  var list = (await Api("GET", "Notifications", owner)).AsArray();
  Check(list.Count == 50 && list.All(item => item!["userId"]!.GetValue<int>() == owner.Id), "list is scoped to user and capped at 50");
  Check(list[0]!["id"]!.GetValue<int>() == items.Last().Id && list.Select(item => item!["id"]!.GetValue<int>()).SequenceEqual(list.Select(item => item!["id"]!.GetValue<int>()).OrderDescending()), "equal timestamps sort deterministically by ID");
  Check((await Api("GET", "Notifications/unread-count", owner)).GetValue<int>() == 55, "unread count includes records beyond visible 50");
  Check(list[0]!["createdAt"]!.GetValue<string>().EndsWith('Z'), "notification timestamps are explicitly UTC");
  var unread = (await Api("GET", "Notifications?unreadOnly=true", owner)).AsArray();
  Check(unread.Count == 50 && unread.All(item => !item!["isRead"]!.GetValue<bool>()), "unread filter excludes already-read records");
  var spoofed = (await Api("GET", $"Notifications?userId={other.Id}", owner)).AsArray();
  Check(spoofed.All(item => item!["userId"]!.GetValue<int>() == owner.Id), "query userId cannot change recipient scope");
  await Api("PUT", $"Notifications/{items[54].Id}/read", owner);
  Check((await Api("GET", "Notifications/unread-count", owner)).GetValue<int>() == 54, "reading one decrements the server count");
  await Api("PUT", $"Notifications/{items[54].Id}/read", owner);
  Check((await Api("GET", "Notifications/unread-count", owner)).GetValue<int>() == 54, "reading an already-read notification is idempotent");
  await Api("PUT", $"Notifications/{foreign.Id}/read", owner, 404); await Api("PUT", "Notifications/2147483647/read", owner, 404);
  Check((await Api("GET", "Notifications/unread-count", other)).GetValue<int>() == 1, "foreign and missing notification writes return 404 without changing another user");
  await Task.WhenAll(Api("PUT", "Notifications/read-all", owner), Api("PUT", $"Notifications/{items[0].Id}/read", owner));
  Check((await Api("GET", "Notifications/unread-count", owner)).GetValue<int>() == 0 && (await Api("GET", "Notifications?unreadOnly=true", owner)).AsArray().Count == 0, "read-all covers hidden older records and concurrent reads");
  Check((await Api("GET", "Notifications/unread-count", other)).GetValue<int>() == 1, "read-all never affects other users");
  await Api("PUT", "Notifications/read-all", owner);
  Check((await Api("GET", "Notifications/unread-count", owner)).GetValue<int>() == 0, "repeated read-all is idempotent");
  Console.WriteLine($"Notification API smoke passed: {checks} checks.");
  if (args.Contains("--ui")) {
    var uiIds = items.Skip(52).Take(3).Select(n => n.Id).ToArray();
    await db.Notifications.Where(n => uiIds.Contains(n.Id)).ExecuteUpdateAsync(s => s.SetProperty(n => n.IsRead, false));
    Directory.CreateDirectory(".codex-tmp");
    await File.WriteAllTextAsync(".codex-tmp/notification-ui.json", JsonSerializer.Serialize(new { email = owner.Email, password }));
    Console.WriteLine("Notification UI fixture ready.");
    var deadline = DateTime.UtcNow.AddMinutes(15);
    while (!File.Exists(".codex-tmp/notification-ui.done") && DateTime.UtcNow < deadline) await Task.Delay(500);
  }
} finally {
  db.ChangeTracker.Clear(); var ids = new[] { owner.Id, other.Id }.Where(id => id > 0).ToArray();
  await db.Notifications.Where(n => ids.Contains(n.UserId)).ExecuteDeleteAsync();
  await db.Users.Where(u => ids.Contains(u.Id)).ExecuteDeleteAsync();
  Console.WriteLine("Temporary notification records removed.");
}
