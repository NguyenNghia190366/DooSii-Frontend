using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Net.Http.Headers;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.IdentityModel.Tokens;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Doosii.DAL.Data;
using Doosii.DAL.Models;
using Doosii.DAL.Models.Store;
using Doosii.BLL.Services;

using var config = JsonDocument.Parse(await File.ReadAllTextAsync("../BE/Doosii.API/appsettings.json"));
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString()).Options;
await using var db = new AppDbContext(options);
using var http = new HttpClient { BaseAddress = new Uri("http://localhost:5173/api/"), Timeout = TimeSpan.FromSeconds(60) };
var stamp = Guid.NewGuid().ToString("N");
var password = "ProductSmoke!" + stamp[..8];
var owner = new User { Email = $"product-write-{stamp}@example.com", FullName = "Shop kiểm thử", Role = "Shopper", PasswordHash = BCrypt.Net.BCrypt.HashPassword(password) };
var other = new User { Email = $"product-other-{stamp}@example.com", FullName = "Other owner", Role = "Shopper", PasswordHash = "unused" };
var category = new Category { Name = "Danh mục kiểm thử", Slug = "write-" + stamp };
var store = new Store { Owner = owner, Name = "Shop kiểm thử sản phẩm", IsActive = true, Address = "Thủ Đức", Phone = "0901234567", Latitude = 10.86, Longitude = 106.77 };
var checks = 0;
var cloudIds = new List<string>();
void Check(bool valid, string label) { if (!valid) throw new Exception("FAIL: " + label); checks++; Console.WriteLine("PASS: " + label); }
string Token(User user) {
  var jwt = config.RootElement.GetProperty("JwtSettings");
  return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(jwt.GetProperty("Issuer").GetString(), jwt.GetProperty("Audience").GetString(),
    new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()), new Claim(ClaimTypes.Role, user.Role) }, expires: DateTime.UtcNow.AddMinutes(30),
    signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.GetProperty("SecretKey").GetString()!)), SecurityAlgorithms.HmacSha256)));
}
async Task<(int Status, JsonNode? Body)> Request(string method, string url, JsonNode? body = null, User? user = null) {
  using var request = new HttpRequestMessage(new HttpMethod(method), url);
  if (user != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(user));
  if (body != null) request.Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json");
  using var response = await http.SendAsync(request);
  var raw = await response.Content.ReadAsStringAsync();
  if ((int)response.StatusCode >= 500) throw new Exception($"Server failed {method} {url}: {raw}");
  return ((int)response.StatusCode, string.IsNullOrEmpty(raw) ? null : JsonNode.Parse(raw));
}
async Task<JsonNode> Api(string method, string url, JsonNode? body = null, int expected = 200, User? user = null) {
  var result = await Request(method, url, body, user);
  if (result.Status != expected) throw new Exception($"Expected {expected}, got {result.Status}: {result.Body}");
  return result.Body?["data"]?.DeepClone() ?? new JsonObject();
}
JsonNode Payload() => JsonSerializer.SerializeToNode(new {
  categoryId = category.Id, title = "Áo kiểm thử", price = 150000, description = "Mô tả kiểm thử", size = "M", conditionPercent = 83,
  styleTags = "[\"Y2K\"]", imageUrls = new[] { "http://localhost:5173/YorForgerUser.jpg", "http://localhost:5173/LoidForgerUser.jpg" },
  clientRequestId = Guid.NewGuid(),
  details = new { brand = "Thương hiệu", origin = "Việt Nam", material = "Cotton", colors = new[] { "Đen", "Trắng" }, garmentType = "top", condition = "good", hasDefects = true, styleTagIds = new[] { "y2k" },
    measurements = new[] { new { name = "Dài áo", unit = "cm", value = 65.5 } }, sizeGuideUrl = "http://localhost:5173/YorForgerUser.jpg",
    defects = new[] { new { type = "Vết bẩn", location = "Cổ áo", severity = "Nhẹ", note = "Nhỏ", imageUrls = new[] { "http://localhost:5173/LoidForgerUser.jpg" } } } }
})!;
try {
  db.Users.AddRange(owner, other); db.Categories.Add(category); await db.SaveChangesAsync();
  db.MerchantProfiles.Add(new MerchantProfile { UserId = owner.Id, StoreName = store.Name, KycStatus = "APPROVED", Phone = store.Phone, Address = store.Address, IdCardFrontUrl = "https://example.com/front.jpg", IdCardBackUrl = "https://example.com/back.jpg" });
  store.Locations.Add(new StoreLocation { Latitude = store.Latitude, Longitude = store.Longitude, Address = store.Address });
  db.Stores.Add(store); await db.SaveChangesAsync();
  await Api("GET", "products/mine", expected: 401); Check(true, "private inventory requires login");
  var payload = Payload();
  var created = await Api("POST", $"stores/{store.Id}/products", payload, 201, owner);
  var id = created["id"]!.GetValue<int>();
  Check(created["details"]!["material"]!.GetValue<string>() == "Cotton" && created["images"]!.AsArray().Count == 2, "create stores product and images together with rich metadata");
  Check(created["details"]!["styleTagIds"]![0]!.GetValue<string>() == "y2k", "stable style-tag identifiers survive API storage");
  var again = await Api("POST", $"stores/{store.Id}/products", payload, 201, owner);
  Check(again["id"]!.GetValue<int>() == id && await db.Products.CountAsync(p => p.StoreId == store.Id) == 1, "retry with same client request does not duplicate product");
  var racePayload = Payload();
  var races = await Task.WhenAll(Request("POST", $"stores/{store.Id}/products", racePayload, owner), Request("POST", $"stores/{store.Id}/products", racePayload, owner));
  Check(races.All(r => r.Status == 201) && races[0].Body!["data"]!["id"]!.GetValue<int>() == races[1].Body!["data"]!["id"]!.GetValue<int>(), "simultaneous creates are idempotent");
  var detail = await Api("GET", $"products/{id}");
  Check(detail["details"]!["defects"]![0]!["imageUrls"]![0]!.GetValue<string>().Contains("Loid") && detail["details"]!["measurements"]![0]!["value"]!.GetValue<double>() == 65.5, "public reload retains guide, defects and measurements");
  await Api("GET", $"products/{id}/manage", expected: 403, user: other);
  var update = payload.DeepClone(); update["version"] = created["version"]!.DeepClone(); update["title"] = "Áo đã sửa";
  await Api("PUT", $"products/{id}", update, 403, other); Check(true, "other account cannot manage or edit owner's product");
  update["imageUrls"] = JsonSerializer.SerializeToNode(new[] { "http://localhost:5173/LoidForgerUser.jpg", "http://localhost:5173/YorForgerUser.jpg" });
  var edited = await Api("PUT", $"products/{id}", update, user: owner);
  Check(edited["images"]![0]!["imageUrl"]!.GetValue<string>().Contains("Loid"), "edit retains existing images with new cover order");
  await Api("PUT", $"products/{id}", update, 409, owner); Check(true, "stale version rejects overwrite");
  var broken = update.DeepClone(); broken["version"] = edited["version"]!.DeepClone(); broken["details"]!["measurements"]![0]!["value"] = -1;
  await Api("PUT", $"products/{id}", broken, 400, owner);
  var unchanged = await Api("GET", $"products/{id}/manage", user: owner);
  Check(unchanged["version"]!.GetValue<string>() == edited["version"]!.GetValue<string>(), "invalid save leaves persisted product unchanged");
  var publication = new JsonObject { ["version"] = edited["version"]!.DeepClone(), ["isPublished"] = false };
  await Api("PATCH", $"products/{id}/publication", publication, 403, other);
  var hidden = await Api("PATCH", $"products/{id}/publication", publication, user: owner);
  await Api("GET", $"products/{id}", expected: 404);
  var hiddenPage = await Api("GET", "products/mine?state=HIDDEN", user: owner);
  Check(hiddenPage["totalCount"]!.GetValue<int>() == 1 && hiddenPage["items"]![0]!["id"]!.GetValue<int>() == id, "hidden product is private and appears in owner hidden inventory");
  await using (var lockDb = new AppDbContext(options)) {
    var locks = new MockProductLockService(lockDb, NullLogger<MockProductLockService>.Instance);
    Check(!await locks.LockProductAsync(id, 1), "hidden product cannot be reserved");
  }
  publication["version"] = hidden["version"]!.DeepClone(); publication["isPublished"] = true;
  var published = await Api("PATCH", $"products/{id}/publication", publication, user: owner);
  await Api("GET", $"products/{id}"); Check(true, "relisting restores public detail");
  update["version"] = published["version"]!.DeepClone(); update["title"] = "Lưu song song";
  var editRaces = await Task.WhenAll(Request("PUT", $"products/{id}", update, owner), Request("PUT", $"products/{id}", update, owner));
  Check(editRaces.Count(r => r.Status == 200) == 1 && editRaces.Count(r => r.Status == 409) == 1, "two editors with same version yield one save and one conflict");
  var current = await Api("GET", $"products/{id}/manage", user: owner);
  update["version"] = current["version"]!.DeepClone();
  store.IsActive = false; await db.SaveChangesAsync();
  await Api("PUT", $"products/{id}", update, 403, owner); Check(true, "inactive shop cannot edit");
  store.IsActive = true; var profile = await db.MerchantProfiles.SingleAsync(p => p.UserId == owner.Id); profile.KycStatus = "PENDING"; await db.SaveChangesAsync();
  await Api("PUT", $"products/{id}", update, 403, owner); Check(true, "unapproved KYC cannot edit");
  profile.KycStatus = "APPROVED"; await db.SaveChangesAsync();
  await db.Products.Where(p => p.Id == id).ExecuteUpdateAsync(s => s.SetProperty(p => p.Status, "LOCKED"));
  await Api("PUT", $"products/{id}", update, 409, owner); publication["version"] = current["version"]!.DeepClone();
  await Api("PATCH", $"products/{id}/publication", publication, 409, owner);
  Check((await Api("GET", "products/mine?state=LOCKED", user: owner))["totalCount"]!.GetValue<int>() == 1, "locked product stays in owner inventory but cannot be edited or hidden");
  await db.Products.Where(p => p.Id == id).ExecuteUpdateAsync(s => s.SetProperty(p => p.Status, "SOLD"));
  await Api("PUT", $"products/{id}", update, 409, owner); await Api("DELETE", $"products/{id}", expected: 409, user: owner);
  Check((await Api("GET", "products/mine?state=SOLD", user: owner))["totalCount"]!.GetValue<int>() == 1, "sold product cannot be edited/deleted and remains in owner inventory");
  var invalidCreate = Payload(); invalidCreate["imageUrls"] = new JsonArray("javascript:alert(1)");
  await Api("POST", $"stores/{store.Id}/products", invalidCreate, 400, owner);
  Check(await db.Products.CountAsync(p => p.StoreId == store.Id) == 2, "invalid image URL does not create partial product");
  await Api("GET", "products/mine?pageSize=25", expected: 400, user: owner); await Api("GET", "products/mine?state=bad", expected: 400, user: owner);
  Check(true, "owner pagination/filter validate inputs");
  using (var uploadRequest = new HttpRequestMessage(HttpMethod.Post, "uploads/image?folder=products")) {
    uploadRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(owner));
    using var form = new MultipartFormDataContent();
    var bytes = await File.ReadAllBytesAsync("public/YorForgerUser.jpg");
    using var file = new ByteArrayContent(bytes); file.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg"); form.Add(file, "file", "product-smoke.jpg"); uploadRequest.Content = form;
    using var response = await http.SendAsync(uploadRequest);
    var result = JsonNode.Parse(await response.Content.ReadAsStringAsync());
    if ((int)response.StatusCode == 503) Console.WriteLine("LIMITATION: Cloudinary is not configured; upload API returns explicit 503.");
    else {
      if ((int)response.StatusCode != 201) throw new Exception("Upload failed: " + result);
      cloudIds.Add(result!["data"]!["publicId"]!.GetValue<string>());
      Check(result["data"]!["secureUrl"]!.GetValue<string>().StartsWith("https://"), "real multipart upload returns a secure cloud image URL");
    }
  }
  Console.WriteLine($"Product write smoke passed: {checks} checks.");
  if (args.Contains("--ui")) {
    await db.Products.Where(p => p.Id == id).ExecuteUpdateAsync(s => s.SetProperty(p => p.Status, "AVAILABLE"));
    Directory.CreateDirectory(".codex-tmp");
    await File.WriteAllTextAsync(".codex-tmp/product-write-ui.json", JsonSerializer.Serialize(new { email = owner.Email, password, productId = id, storeId = store.Id }));
    Console.WriteLine("Temporary UI fixture ready.");
    var until = DateTime.UtcNow.AddMinutes(15);
    while (!File.Exists(".codex-tmp/product-write-ui.done") && DateTime.UtcNow < until) await Task.Delay(500);
  }
} finally {
  foreach (var publicId in cloudIds) await Api("DELETE", "uploads/" + publicId, user: owner);
  db.ChangeTracker.Clear();
  if (store.Id > 0) {
    var ids = await db.Products.Where(p => p.StoreId == store.Id).Select(p => p.Id).ToListAsync();
    await db.ProductImages.Where(p => ids.Contains(p.ProductId)).ExecuteDeleteAsync();
    await db.Products.Where(p => p.StoreId == store.Id).ExecuteDeleteAsync();
    await db.StoreLocations.Where(p => p.StoreId == store.Id).ExecuteDeleteAsync();
    await db.Stores.Where(p => p.Id == store.Id).ExecuteDeleteAsync();
  }
  await db.MerchantProfiles.Where(p => p.UserId == owner.Id).ExecuteDeleteAsync();
  await db.RefreshTokens.Where(p => p.UserId == owner.Id || p.UserId == other.Id).ExecuteDeleteAsync();
  await db.Users.Where(p => p.Id == owner.Id || p.Id == other.Id).ExecuteDeleteAsync();
  if (category.Id > 0) await db.Categories.Where(p => p.Id == category.Id).ExecuteDeleteAsync();
  Console.WriteLine("Temporary product write records removed.");
}
