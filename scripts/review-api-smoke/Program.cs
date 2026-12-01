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
var password = "ReviewTest123!";
User MakeUser(string name, string role = "CasualUser") => new() { Email = $"review-{name}-{stamp}@example.com", FullName = "Kiểm thử " + name, Role = role, PasswordHash = BCrypt.Net.BCrypt.HashPassword(password) };
var seller = MakeUser("seller", "Shopper"); var seller2 = MakeUser("seller2", "Shopper");
var buyer = MakeUser("buyer"); var other = MakeUser("other"); var outsider = MakeUser("outsider"); var banned = MakeUser("banned", "Banned"); var admin = MakeUser("admin", "Admin");
var users = new List<User> { seller, seller2, buyer, other, outsider, banned, admin };
var category = new Category { Name = "Danh mục kiểm thử đánh giá", Slug = "review-" + stamp };
var store = new Store { Owner = seller, Name = "Shop kiểm thử đánh giá", IsActive = true, Address = "Thủ Đức", Latitude = 10.86, Longitude = 106.77, Phone = "0901234567" };
var store2 = new Store { Owner = seller2, Name = "Shop khác kiểm thử", IsActive = true };
var orders = new List<Order>(); var products = new List<Product>(); var checks = 0;
void Check(bool condition, string label) { if (!condition) throw new Exception("FAIL: " + label); checks++; Console.WriteLine("PASS: " + label); }
string Token(User user, string? roleOverride = null) {
  var jwt = config.RootElement.GetProperty("JwtSettings");
  return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(jwt.GetProperty("Issuer").GetString(), jwt.GetProperty("Audience").GetString(),
    new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()), new Claim(ClaimTypes.Role, roleOverride ?? user.Role) }, expires: DateTime.UtcNow.AddMinutes(30),
    signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.GetProperty("SecretKey").GetString()!)), SecurityAlgorithms.HmacSha256)));
}
async Task<(int Status, JsonNode Body)> Send(string method, string path, JsonNode? body = null, User? user = null, string? roleOverride = null) {
  using var request = new HttpRequestMessage(new HttpMethod(method), path);
  if (user != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(user, roleOverride));
  if (body != null) request.Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json");
  using var response = await http.SendAsync(request);
  var raw = await response.Content.ReadAsStringAsync();
  if ((int)response.StatusCode >= 500) throw new Exception($"Server error {path}: {raw}");
  return ((int)response.StatusCode, string.IsNullOrWhiteSpace(raw) ? new JsonObject() : JsonNode.Parse(raw)!);
}
async Task<JsonNode> Api(string method, string path, JsonNode? body = null, int expected = 200, User? user = null) {
  var result = await Send(method, path, body, user);
  if (result.Status != expected) throw new Exception($"Expected {expected}, got {result.Status}: {path}: {result.Body}");
  return result.Body["data"]?.DeepClone() ?? new JsonObject();
}
JsonNode ReviewBody(int rating = 5, string comment = "Hàng đẹp, đúng mô tả", int? orderId = null, string[]? images = null) => JsonSerializer.SerializeToNode(new { rating, comment, orderId, images })!;
async Task<Order> MakeOrder(User customer, Store shop, string status) {
  var product = new Product { StoreId = shop.Id, CategoryId = category.Id, Title = "Áo kiểm thử đánh giá", Price = 120000, Status = status == OrderStatus.CompletedReleased ? "SOLD" : "AVAILABLE" };
  product.Images.Add(new ProductImage { ImageUrl = "http://localhost:5173/YorForgerUser.jpg" });
  db.Products.Add(product); await db.SaveChangesAsync(); products.Add(product);
  var order = new Order { BuyerId = customer.Id, SellerId = shop.OwnerId, Status = status, ProductPrice = product.Price, TotalAmount = product.Price,
    ReceiverName = "Người nhận kiểm thử", ReceiverPhone = "0901234567", ShippingAddress = "Thủ Đức", CompletedAt = status == OrderStatus.CompletedReleased ? DateTime.UtcNow : null,
    Items = new List<OrderItem> { new() { ProductId = product.Id, ProductNameSnapshot = product.Title, PriceSnapshot = product.Price } } };
  db.Orders.Add(order); await db.SaveChangesAsync(); orders.Add(order); return order;
}
async Task CheckCache(int count, decimal average) {
  var current = await db.Stores.AsNoTracking().SingleAsync(s => s.Id == store.Id);
  Check(current.RatingCount == count && current.RatingAverage == average, "cached shop summary matches committed reviews");
}
try {
  db.Users.AddRange(users); db.Categories.Add(category); await db.SaveChangesAsync();
  db.Stores.AddRange(store, store2); await db.SaveChangesAsync();
  foreach (var owner in new[] { seller, seller2 }) db.MerchantProfiles.Add(new MerchantProfile { UserId = owner.Id, StoreName = "Shop test", KycStatus = "APPROVED", Phone = "0901234567", Address = "Thủ Đức", IdCardFrontUrl = "https://example.com/front.jpg", IdCardBackUrl = "https://example.com/back.jpg" });
  await db.SaveChangesAsync();
  var completed = await MakeOrder(buyer, store, OrderStatus.CompletedReleased);
  var completed2 = await MakeOrder(other, store, OrderStatus.CompletedReleased);
  var foreign = await MakeOrder(buyer, store2, OrderStatus.CompletedReleased);
  var incomplete = await MakeOrder(outsider, store, OrderStatus.InTransit);
  var path = $"stores/{store.Id}/reviews";
  var initial = await Api("GET", path);
  Check(initial["totalReviews"]!.GetValue<int>() == 0 && initial["ratingAverage"]!.GetValue<decimal>() == 0, "public empty shop reviews succeed");
  await Api("GET", path + "/mine", expected: 401); await Api("POST", path, ReviewBody(), 401);
  Check(true, "eligibility and mutations require authentication");
  var eligible = await Api("GET", path + "/mine", user: buyer);
  Check(eligible["canCreate"]!.GetValue<bool>() && eligible["eligibleOrderId"]!.GetValue<int>() == completed.Id, "eligible buyer gets server-selected completed order");
  Check(!(await Api("GET", path + $"/mine?orderId={foreign.Id}", user: buyer))["canCreate"]!.GetValue<bool>(), "eligibility cannot use order from another shop");
  Check(!(await Api("GET", path + "/mine", user: seller))["canCreate"]!.GetValue<bool>(), "owner cannot review own shop");
  var context = await Api("GET", $"orders/{completed.Id}/review-context", user: buyer);
  Check(context.AsArray().Count == 1 && context[0]!["storeId"]!.GetValue<int>() == store.Id, "completed order returns server-resolved review shop");
  await Api("GET", $"orders/{completed.Id}/review-context", expected: 404, user: other);
  await Api("GET", $"orders/{incomplete.Id}/review-context", expected: 404, user: outsider);
  Check(true, "order review context hides other buyers and incomplete orders");
  await Api("POST", path, ReviewBody(orderId: foreign.Id), 400, buyer);
  await Api("POST", path, ReviewBody(orderId: incomplete.Id), 400, outsider);
  await Api("POST", path, ReviewBody(), 400, seller);
  await Api("POST", path, ReviewBody(), 403, banned);
  Check(true, "BE rejects foreign/incomplete/self/banned review writes");
  foreach (var body in new[] { ReviewBody(0), ReviewBody(6), ReviewBody(comment: new string('x', 2001)), ReviewBody(images: new[] { "javascript:alert(1)" }), ReviewBody(images: Enumerable.Repeat("https://example.com/a.jpg", 4).ToArray()) }) await Api("POST", path, body, 400, buyer);
  Check(true, "invalid rating, comment and image payloads are rejected");
  var same = await Task.WhenAll(Send("POST", path, ReviewBody(orderId: completed.Id), buyer), Send("POST", path, ReviewBody(orderId: completed.Id), buyer));
  Check(same.Count(r => r.Status == 201) == 1 && same.Count(r => r.Status == 409) == 1 && await db.StoreReviews.CountAsync(r => r.StoreId == store.Id && r.UserId == buyer.Id) == 1, "concurrent create produces one review per buyer/shop");
  var reviewId = same.Single(r => r.Status == 201).Body["data"]!["reviewId"]!.GetValue<int>();
  var second = await Api("POST", path, ReviewBody(4, "Shop tốt", completed2.Id), 201, other);
  var secondId = second["reviewId"]!.GetValue<int>();
  await CheckCache(2, 4.5m);
  var my = await Api("GET", path + "/mine", user: buyer);
  Check(my["review"]!["reviewId"]!.GetValue<int>() == reviewId && !my["canCreate"]!.GetValue<bool>(), "private endpoint retrieves existing review and disables another create");
  await Api("PUT", path + $"/{reviewId}", ReviewBody(1), 403, other);
  await Api("DELETE", path + $"/{reviewId}", expected: 403, user: other);
  await Api("PUT", $"stores/{store2.Id}/reviews/{reviewId}", ReviewBody(1), 404, buyer);
  Check(true, "edit/delete reject another author and mismatched shop");
  var changed = await Api("PUT", path + $"/{reviewId}", ReviewBody(2, "  Cập nhật nhận xét  ", images: new[] { "https://example.com/photo.jpg" }), user: buyer);
  Check(changed["comment"]!.GetValue<string>() == "Cập nhật nhận xét" && changed["images"]!.AsArray().Count == 1 && changed["updatedAt"] != null, "author edits only rating/comment/images and timestamps are returned");
  await CheckCache(2, 3m);
  var concurrent = await Task.WhenAll(Send("PUT", path + $"/{reviewId}", ReviewBody(3), buyer), Send("PUT", path + $"/{secondId}", ReviewBody(5), other));
  Check(concurrent.All(r => r.Status == 200), "two authors can update concurrently without lost shop statistics");
  await CheckCache(2, 4m);
  var forged = await Send("DELETE", path + $"/{reviewId}", user: other, roleOverride: "Admin");
  Check(forged.Status == 403, "admin deletion checks current DB role as well as token");
  await Api("DELETE", path + $"/{secondId}", user: other); await CheckCache(1, 3m);
  await Api("DELETE", path + $"/{reviewId}", user: admin); await CheckCache(0, 0m);
  Check((await Api("GET", path + "/mine", user: buyer))["canCreate"]!.GetValue<bool>(), "after delete eligible buyer can review again");
  var fixtureTime = DateTime.UtcNow;
  for (var i = 0; i < 12; i++) {
    var author = MakeUser("page-" + i); users.Add(author); db.Users.Add(author); await db.SaveChangesAsync();
    db.StoreReviews.Add(new StoreReview { StoreId = store.Id, UserId = author.Id, Rating = i % 5 + 1, Comment = "Đánh giá kiểm thử " + i, CreatedAt = fixtureTime });
  }
  await db.SaveChangesAsync();
  var first = await Api("GET", path + "?pageSize=10"); var last = await Api("GET", path + "?page=2&pageSize=10");
  Check(first["totalReviews"]!.GetValue<int>() == 12 && first["items"]!.AsArray().Count == 10 && last["items"]!.AsArray().Count == 2 && !first["items"]!.AsArray().Select(r => r!["reviewId"]!.GetValue<int>()).Intersect(last["items"]!.AsArray().Select(r => r!["reviewId"]!.GetValue<int>())).Any(), "equal timestamp review pages have stable identities and correct count");
  var high = await Api("GET", path + "?sortBy=highest"); var low = await Api("GET", path + "?sortBy=lowest");
  Check(high["items"]![0]!["rating"]!.GetValue<int>() == 5 && low["items"]![0]!["rating"]!.GetValue<int>() == 1, "server sorting supports highest and lowest ratings");
  Check(!high["items"]![0]!.AsObject().ContainsKey("email") && !high["items"]![0]!.AsObject().ContainsKey("orderId"), "public reviews do not expose email or order metadata");
  foreach (var query in new[] { "page=0", "page=2147483647", "pageSize=51", "sortBy=random" }) await Api("GET", path + "?" + query, expected: 400);
  Check(true, "review query validation prevents overflow and invalid sorts");
  store.IsActive = false; await db.SaveChangesAsync();
  await Api("GET", path, expected: 404); await Api("POST", path, ReviewBody(), 403, buyer);
  Check(true, "inactive shop hides public reviews and rejects new writes");
  store.IsActive = true; await db.SaveChangesAsync();
  Console.WriteLine($"Review API smoke passed: {checks} checks.");
  if (args.Contains("--ui")) {
    Directory.CreateDirectory(".codex-tmp");
    await File.WriteAllTextAsync(".codex-tmp/review-ui.json", JsonSerializer.Serialize(new { storeId = store.Id, orderId = completed.Id, email = buyer.Email, password }));
    Console.WriteLine("Review UI fixture ready.");
    var deadline = DateTime.UtcNow.AddMinutes(15);
    while (!File.Exists(".codex-tmp/review-ui.done") && DateTime.UtcNow < deadline) await Task.Delay(500);
  }
} finally {
  db.ChangeTracker.Clear();
  var storeIds = new[] { store.Id, store2.Id }.Where(id => id > 0).ToArray();
  await db.StoreReviews.Where(r => storeIds.Contains(r.StoreId)).ExecuteDeleteAsync();
  var orderIds = orders.Select(o => o.Id).ToArray();
  await db.OrderItems.Where(i => orderIds.Contains(i.OrderId)).ExecuteDeleteAsync();
  await db.Orders.Where(o => orderIds.Contains(o.Id)).ExecuteDeleteAsync();
  var productIds = products.Select(p => p.Id).ToArray();
  await db.ProductImages.Where(i => productIds.Contains(i.ProductId)).ExecuteDeleteAsync();
  await db.Products.Where(p => productIds.Contains(p.Id)).ExecuteDeleteAsync();
  await db.Stores.Where(s => storeIds.Contains(s.Id)).ExecuteDeleteAsync();
  var userIds = users.Where(u => u.Id > 0).Select(u => u.Id).ToArray();
  await db.MerchantProfiles.Where(m => userIds.Contains(m.UserId)).ExecuteDeleteAsync();
  await db.Users.Where(u => userIds.Contains(u.Id)).ExecuteDeleteAsync();
  await db.Categories.Where(c => c.Id == category.Id).ExecuteDeleteAsync();
  Console.WriteLine("Temporary review records removed.");
}


