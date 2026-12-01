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
using Doosii.DAL.Models.Forum;

using var config = JsonDocument.Parse(await File.ReadAllTextAsync("../BE/Doosii.API/appsettings.json"));
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString()).Options;
await using var db = new AppDbContext(options);
using var http = new HttpClient { BaseAddress = new Uri("http://localhost:5173/api/"), Timeout = TimeSpan.FromSeconds(45) };
var stamp = Guid.NewGuid().ToString("N"); const string password = "ChatTest123!";
User User(string name, string role = "CasualUser") => new() { Email = $"chat-{name}-{stamp}@example.com", FullName = "Kiểm thử chat " + name, Role = role, PasswordHash = BCrypt.Net.BCrypt.HashPassword(password) };
var seller = User("seller", "Shopper"); var seller2 = User("seller2", "Shopper"); var buyer = User("buyer"); var outsider = User("outsider"); var banned = User("banned", "Banned");
var users = new[] { seller, seller2, buyer, outsider, banned };
var category = new Category { Name = "Danh mục kiểm thử chat", Slug = "chat-" + stamp };
var store = new Store { Owner = seller, Name = "Shop kiểm thử chat", IsActive = true, Phone = "0901234567", Address = "Thủ Đức", Latitude = 10.86, Longitude = 106.77 };
var store2 = new Store { Owner = seller2, Name = "Shop khác kiểm thử chat", IsActive = true };
var products = new List<Product>(); var checks = 0;
void Check(bool condition, string label) { if (!condition) throw new Exception("FAIL: " + label); checks++; Console.WriteLine("PASS: " + label); }
string Token(User user) {
  var jwt = config.RootElement.GetProperty("JwtSettings");
  return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(jwt.GetProperty("Issuer").GetString(), jwt.GetProperty("Audience").GetString(),
    new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()), new Claim(ClaimTypes.Role, user.Role) }, expires: DateTime.UtcNow.AddMinutes(40), signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.GetProperty("SecretKey").GetString()!)), SecurityAlgorithms.HmacSha256)));
}
async Task<JsonNode> Api(string method, string path, User? user = null, object? body = null, int expected = 200) {
  using var request = new HttpRequestMessage(new HttpMethod(method), path);
  if (user != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(user));
  if (body != null) request.Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
  using var response = await http.SendAsync(request); var raw = await response.Content.ReadAsStringAsync();
  if ((int)response.StatusCode != expected) throw new Exception($"Expected {expected}, got {(int)response.StatusCode}: {path}: {raw}");
  return string.IsNullOrWhiteSpace(raw) ? new JsonObject() : JsonNode.Parse(raw)!["data"]?.DeepClone() ?? new JsonObject();
}
if (args.Contains("--cleanup")) {
  using var fixture = JsonDocument.Parse(await File.ReadAllTextAsync(".codex-tmp/chat-ui.json"));
  var email = fixture.RootElement.GetProperty("buyerEmail").GetString()!;
  if (!System.Text.RegularExpressions.Regex.IsMatch(email, "^chat-buyer-[a-f0-9]{32}@example[.]com$")) throw new Exception("Unexpected fixture identity");
  var oldStamp = email[11..^12];
  var fixtureEmails = new[] { "seller", "seller2", "buyer", "outsider", "banned" }.Select(label => $"chat-{label}-{oldStamp}@example.com").ToArray();
  var oldIds = await db.Users.Where(u => fixtureEmails.Contains(u.Email)).Select(u => u.Id).ToArrayAsync();
  var oldStores = await db.Stores.Where(s => oldIds.Contains(s.OwnerId)).Select(s => s.Id).ToArrayAsync();
  var oldProducts = await db.Products.Where(p => oldStores.Contains(p.StoreId)).Select(p => p.Id).ToArrayAsync();
  if (await db.Orders.AnyAsync(o => oldIds.Contains(o.BuyerId) || oldIds.Contains(o.SellerId))) throw new Exception("Fixture unexpectedly has orders; refusing cleanup");
  await db.Conversations.Where(c => oldIds.Contains(c.BuyerId) || oldIds.Contains(c.SellerId)).ExecuteDeleteAsync();
  await db.ProductImages.Where(i => oldProducts.Contains(i.ProductId)).ExecuteDeleteAsync(); await db.Products.Where(p => oldProducts.Contains(p.Id)).ExecuteDeleteAsync();
  await db.Stores.Where(s => oldStores.Contains(s.Id)).ExecuteDeleteAsync(); await db.MerchantProfiles.Where(m => oldIds.Contains(m.UserId)).ExecuteDeleteAsync(); await db.Users.Where(u => oldIds.Contains(u.Id)).ExecuteDeleteAsync();
  await db.Categories.Where(c => c.Slug == "chat-" + oldStamp).ExecuteDeleteAsync(); Console.WriteLine("Previous interrupted chat fixture cleaned."); return;
}
try {
  db.Users.AddRange(users); db.Categories.Add(category); await db.SaveChangesAsync(); db.Stores.AddRange(store, store2); await db.SaveChangesAsync();
  foreach (var owner in new[] { seller, seller2 }) db.MerchantProfiles.Add(new MerchantProfile { UserId = owner.Id, StoreName = "Shop test", Phone = "0901234567", Address = "Thủ Đức", KycStatus = "APPROVED", IdCardFrontUrl = "https://example.com/front.jpg", IdCardBackUrl = "https://example.com/back.jpg" });
  for (var i = 0; i < 3; i++) { var p = new Product { StoreId = i == 2 ? store2.Id : store.Id, CategoryId = category.Id, Title = "Áo sơ mi kiểm thử chat " + i, Price = 125000 + i, Status = i == 1 ? "SOLD" : "AVAILABLE" }; p.Images.Add(new ProductImage { ImageUrl = "http://localhost:5173/YorForgerUser.jpg" }); products.Add(p); db.Products.Add(p); }
  await db.SaveChangesAsync();
  await Api("GET", "chat/conversations", expected: 401); await Api("POST", "chat/conversations", body: new { sellerId = seller.Id }, expected: 401); Check(true, "chat requires authentication");
  await Api("POST", "chat/conversations", buyer, new { sellerId = buyer.Id }, 400); await Api("POST", "chat/conversations", buyer, new { sellerId = outsider.Id }, 404); await Api("POST", "chat/conversations", banned, new { sellerId = seller.Id }, 403); Check(true, "self/non-shop/banned chat creation is rejected");
  await Api("POST", "chat/conversations", buyer, new { sellerId = seller.Id, productId = products[2].Id }, 404); Check(true, "product context must belong to requested seller");
  var general = await Task.WhenAll(Api("POST", "chat/conversations", buyer, new { sellerId = seller.Id }), Api("POST", "chat/conversations", buyer, new { sellerId = seller.Id }));
  Check(general[0]["id"]!.GetValue<int>() == general[1]["id"]!.GetValue<int>() && await db.Conversations.CountAsync(c => c.BuyerId == buyer.Id && c.SellerId == seller.Id && c.ProductId == null) == 1, "concurrent general-chat creation is idempotent for null product");
  var specific = await Task.WhenAll(Api("POST", "chat/conversations", buyer, new { sellerId = seller.Id, productId = products[0].Id }), Api("POST", "chat/conversations", buyer, new { sellerId = seller.Id, productId = products[0].Id }));
  var id = specific[0]["id"]!.GetValue<int>(); var path = $"chat/conversations/{id}";
  Check(id == specific[1]["id"]!.GetValue<int>() && specific[0]["product"]!["productId"]!.GetValue<int>() == products[0].Id, "product conversation reuses identity and actual server context");
  Check((await Api("GET", "chat/conversations", buyer))["totalCount"]!.GetValue<int>() == 2 && (await Api("GET", "chat/conversations", seller))["totalCount"]!.GetValue<int>() == 2 && (await Api("GET", "chat/conversations", outsider))["totalCount"]!.GetValue<int>() == 0, "buyer and seller inboxes only contain their own conversations");
  var meta = await Api("GET", path, seller); Check(meta["storeId"]!.GetValue<int>() == store.Id && !meta["buyer"]!.AsObject().ContainsKey("email"), "private metadata returns shop display identity without email/credentials");
  foreach (var endpoint in new[] { path, path + "/messages" }) await Api("GET", endpoint, outsider, expected: 403);
  await Api("PUT", path + "/read", outsider, expected: 403); await Api("POST", path + "/messages", outsider, new { content = "attack", clientRequestId = Guid.NewGuid() }, 403); await Api("POST", path + "/product-card", outsider, new { productId = products[0].Id }, 403); Check(true, "non-member cannot read, mark, send or attach product cards");
  await Api("POST", path + "/messages", buyer, new { content = "  " }, 400); await Api("POST", path + "/messages", buyer, new { content = new string('x', 2001) }, 400); await Api("POST", path + "/messages", buyer, new { content = "Hi", clientRequestId = Guid.Empty }, 400); Check(true, "empty/oversized text and empty retry UUID are rejected");
  var requestId = Guid.NewGuid();
  var duplicate = await Task.WhenAll(Api("POST", path + "/messages", buyer, new { content = "  Xin chào shop  ", clientRequestId = requestId, senderId = outsider.Id }), Api("POST", path + "/messages", buyer, new { content = "  Xin chào shop  ", clientRequestId = requestId }));
  Check(duplicate[0]["id"]!.GetValue<int>() == duplicate[1]["id"]!.GetValue<int>() && await db.ChatMessages.CountAsync(m => m.ConversationId == id && m.SenderId == buyer.Id && m.ClientRequestId == requestId) == 1, "concurrent retry persists one message with authenticated sender");
  Check(duplicate[0]["content"]!.GetValue<string>() == "Xin chào shop" && duplicate[0]["sentAt"]!.GetValue<string>().EndsWith('Z'), "text is trimmed and timestamp is UTC");
  await Api("POST", path + "/messages", buyer, new { content = "changed", clientRequestId = requestId }, 409); Check(true, "reuse of request ID for different content conflicts");
  var reply = await Api("POST", path + "/messages", seller, new { content = "Shop chào bạn", clientRequestId = requestId }); Check(reply["id"]!.GetValue<int>() != duplicate[0]["id"]!.GetValue<int>(), "request IDs are scoped by sender and shop can reply");
  await Api("POST", path + "/product-card", buyer, new { productId = products[2].Id }, 404); Check(true, "product cards cannot attach another seller's item");
  var cardId = Guid.NewGuid(); var card = await Api("POST", path + "/product-card", buyer, new { productId = products[1].Id, clientRequestId = cardId, price = 1 }); var cardRetry = await Api("POST", path + "/product-card", buyer, new { productId = products[1].Id, clientRequestId = cardId });
  Check(card["id"]!.GetValue<int>() == cardRetry["id"]!.GetValue<int>() && card["productCard"]!["price"]!.GetValue<decimal>() == products[1].Price && card["productCard"]!["status"]!.GetValue<string>() == "SOLD", "card retry is idempotent; status and price come from DB");
  var fixtureTime = DateTime.UtcNow;
  var history = Enumerable.Range(1, 73).Select(i => new ChatMessage { ConversationId = id, SenderId = seller.Id, Content = "Tin nhắn kiểm thử cũ " + i, SentAt = fixtureTime }).ToArray(); db.ChatMessages.AddRange(history); await db.SaveChangesAsync();
  var latest = await Api("GET", path + "/messages?latestFirst=true&pageSize=30", buyer); var latestRows = latest["items"]!.AsArray(); var before = latestRows.Last()!["id"]!.GetValue<int>(); var max = latestRows.First()!["id"]!.GetValue<int>();
  Check(latestRows.Count == 30 && latest["hasMore"]!.GetValue<bool>() && latestRows.First()!["id"]!.GetValue<int>() == history.Last().Id, "latest cursor starts with most recent 30 messages");
  var older = await Api("GET", path + $"/messages?latestFirst=true&pageSize=30&beforeId={before}", buyer);
  Check(older["items"]!.AsArray().Count == 30 && !older["items"]!.AsArray().Select(r => r!["id"]!.GetValue<int>()).Intersect(latestRows.Select(r => r!["id"]!.GetValue<int>())).Any(), "older cursor page has no overlap for equal timestamps");
  var newMessage = await Api("POST", path + "/messages", seller, new { content = "Tin mới trong lúc tải lịch sử", clientRequestId = Guid.NewGuid() });
  var repeatedOlder = await Api("GET", path + $"/messages?latestFirst=true&pageSize=30&beforeId={before}", buyer);
  Check(older["items"]!.AsArray().Select(r => r!["id"]!.GetValue<int>()).SequenceEqual(repeatedOlder["items"]!.AsArray().Select(r => r!["id"]!.GetValue<int>())), "new arrivals do not shift an older cursor window");
  var catchup = await Api("GET", path + $"/messages?afterId={max}&pageSize=100", buyer); Check(catchup["items"]!.AsArray().Count == 1 && catchup["items"]![0]!["id"]!.GetValue<int>() == newMessage["id"]!.GetValue<int>(), "afterId fetch catches every newly inserted message");
  await Api("PUT", path + $"/read?upToId={max}", buyer); Check((await Api("GET", path, buyer))["unreadCount"]!.GetValue<int>() == 1, "read watermark leaves unseen newer message unread");
  await Api("PUT", path + $"/read?upToId={newMessage["id"]}", buyer); Check((await Api("GET", path, buyer))["unreadCount"]!.GetValue<int>() == 0, "visible watermark clears unread count for recipient only");
  foreach (var query in new[] { "page=0", "page=2147483647", "pageSize=101", "beforeId=0", "beforeId=1&afterId=2" }) await Api("GET", path + "/messages?" + query, buyer, expected: 400); Check(true, "invalid paging and cursors are rejected");
  await db.Conversations.Where(c => c.Id == id).ExecuteUpdateAsync(s => s.SetProperty(c => c.IsClosed, true)); await Api("POST", path + "/messages", buyer, new { content = "new closed", clientRequestId = Guid.NewGuid() }, 409);
  Check((await Api("POST", path + "/messages", buyer, new { content = "Xin chào shop", clientRequestId = requestId }))["id"]!.GetValue<int>() == duplicate[0]["id"]!.GetValue<int>(), "closed conversation rejects new send but accepts already-committed retry");
  await db.Conversations.Where(c => c.Id == id).ExecuteUpdateAsync(s => s.SetProperty(c => c.IsClosed, false));
  products[0].IsPublished = false; await db.SaveChangesAsync(); await Api("POST", "chat/conversations", buyer, new { sellerId = seller.Id, productId = products[0].Id }, 404); Check(!(await Api("GET", path, buyer))["product"]!["isPublic"]!.GetValue<bool>(), "hidden product disables public card link while preserving private history");
  products[0].IsPublished = true; store.IsActive = false; await db.SaveChangesAsync(); await Api("POST", "chat/conversations", buyer, new { sellerId = seller.Id }, 404); await Api("POST", path + "/product-card", buyer, new { productId = products[0].Id }, 404); Check(true, "inactive shop cannot start chat or send new public product card");
  store.IsActive = true; await db.SaveChangesAsync(); await Api("GET", path, banned, expected: 403); Check(true, "banned token cannot read chat");
  Console.WriteLine($"Chat API smoke passed: {checks} checks.");
  if (args.Contains("--ui")) {
    Directory.CreateDirectory(".codex-tmp"); await File.WriteAllTextAsync(".codex-tmp/chat-ui.json", JsonSerializer.Serialize(new { storeId = store.Id, productId = products[0].Id, conversationId = id, buyerEmail = buyer.Email, sellerEmail = seller.Email, password })); Console.WriteLine("Chat UI fixture ready.");
    var deadline = DateTime.UtcNow.AddMinutes(20); while (!File.Exists(".codex-tmp/chat-ui.done") && DateTime.UtcNow < deadline) await Task.Delay(500);
  }
} finally {
  db.ChangeTracker.Clear(); var ids = users.Where(u => u.Id > 0).Select(u => u.Id).ToArray();
  await db.Conversations.Where(c => ids.Contains(c.BuyerId) || ids.Contains(c.SellerId)).ExecuteDeleteAsync();
  var productIds = products.Where(p => p.Id > 0).Select(p => p.Id).ToArray(); await db.ProductImages.Where(i => productIds.Contains(i.ProductId)).ExecuteDeleteAsync(); await db.Products.Where(p => productIds.Contains(p.Id)).ExecuteDeleteAsync();
  var storeIds = new[] { store.Id, store2.Id }.Where(id => id > 0).ToArray(); await db.Stores.Where(s => storeIds.Contains(s.Id)).ExecuteDeleteAsync(); await db.MerchantProfiles.Where(m => ids.Contains(m.UserId)).ExecuteDeleteAsync(); await db.Users.Where(u => ids.Contains(u.Id)).ExecuteDeleteAsync(); await db.Categories.Where(c => c.Id == category.Id).ExecuteDeleteAsync(); Console.WriteLine("Temporary chat records removed.");
}

