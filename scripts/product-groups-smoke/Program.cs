using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Net.Http.Headers;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.IdentityModel.Tokens;
using Microsoft.EntityFrameworkCore;
using Doosii.DAL.Data;
using Doosii.DAL.Models;
using Doosii.DAL.Models.Store;
using Doosii.BLL.DTOs;
using Doosii.BLL.Services;

using var config = JsonDocument.Parse(await File.ReadAllTextAsync("../BE/Doosii.API/appsettings.json"));
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString()).Options;
await using var db = new AppDbContext(options);
using var http = new HttpClient { BaseAddress = new Uri(Environment.GetEnvironmentVariable("PRODUCT_GROUPS_TEST_URL") ?? "http://localhost:5242/api/"), Timeout = TimeSpan.FromSeconds(45) };
var stamp = Guid.NewGuid().ToString("N");
User User(string name, string role) => new() { Email = $"product-groups-{name}-{stamp}@example.com", FullName = "Group test " + name, Role = role, PasswordHash = "unused" };
var owner = User("owner", "Shopper"); var other = User("other", "Shopper"); var buyer = User("buyer", "CasualUser");
var users = new[] { owner, other, buyer };
var store = new Store { Owner = owner, Name = "Group smoke", IsActive = true };
var secondStore = new Store { Owner = other, Name = "Other group smoke", IsActive = true };
var category = new Category { Name = "Group test", Slug = "group-" + stamp };
var checks = 0;
if (args.Contains("--migration")) { await MigrationChecks.Run(options); return; }
void Check(bool condition, string label) { if (!condition) throw new Exception("FAIL: " + label); checks++; Console.WriteLine("PASS: " + label); }
string Token(User u) { var jwt = config.RootElement.GetProperty("JwtSettings"); return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(jwt.GetProperty("Issuer").GetString(), jwt.GetProperty("Audience").GetString(), new[] { new Claim(ClaimTypes.NameIdentifier, u.Id.ToString()), new Claim(ClaimTypes.Role, u.Role) }, expires: DateTime.UtcNow.AddMinutes(50), signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.GetProperty("SecretKey").GetString()!)), SecurityAlgorithms.HmacSha256))); }
async Task<(int Status, JsonNode Data)> Api(string method, string path, User? u = null, JsonNode? body = null, int expected = 200)
{
    using var request = new HttpRequestMessage(new HttpMethod(method), path);
    if (u != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(u));
    if (body != null) request.Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json");
    using var response = await http.SendAsync(request); var raw = await response.Content.ReadAsStringAsync(); var status = (int)response.StatusCode;
    if (expected != 0 && status != expected || status >= 500) throw new Exception($"{method} {path}: expected {expected}, got {status}: {raw}");
    var node = string.IsNullOrEmpty(raw) ? new JsonObject() : JsonNode.Parse(raw)!;
    if (status is 200 or 201 or 400 or 403 or 404 or 409 && node["success"]?.GetValue<bool>() != response.IsSuccessStatusCode) throw new Exception("Invalid envelope: " + raw);
    if (status is 200 or 201 && path.Contains("product-groups")) Check(response.Headers.CacheControl?.NoStore == true, "group response no-store");
    return (status, node["data"]?.DeepClone() ?? new JsonObject());
}
JsonNode Product(decimal price = 120000) => JsonSerializer.SerializeToNode(new { categoryId = category.Id, title = " Áo nhóm ", description = " Mô tả ", price, size = "M", conditionPercent = 90, styleTags = "vintage", imageUrls = new[] { "https://example.com/item.jpg", "https://example.com/back.jpg" },
    details = new { brand = "Brand", origin = "Việt Nam", material = "Cotton", garmentType = "top", condition = "good", colors = new[] { "Đen" }, styleTagIds = new[] { "vintage" }, hasDefects = true, measurements = new[] { new { name = "Dài", unit = "cm", value = 65.5 } }, sizeGuideUrl = "https://example.com/size.jpg", defects = new[] { new { type = "Vết bẩn", location = "Cổ", severity = "Nhẹ", note = "Nhỏ", imageUrls = new[] { "https://example.com/defect.jpg" } } } } })!;
JsonNode Create(int count = 2) => new JsonObject { ["clientRequestId"] = Guid.NewGuid(), ["title"] = " Bài gộp ", ["description"] = " Mô tả chung ", ["sharedImageUrls"] = new JsonArray("https://example.com/cover.jpg", "https://example.com/shared.jpg"), ["items"] = new JsonArray(Enumerable.Range(0, count).Select(i => (JsonNode)new JsonObject { ["clientItemId"] = Guid.NewGuid(), ["product"] = Product(120000 + i) }).ToArray()) };
int Id(JsonNode g) => g["id"]!.GetValue<int>();
int Pid(JsonNode p) => p["productId"]!.GetValue<int>();
JsonNode Edit(JsonNode g) => new JsonObject { ["clientRequestId"] = Guid.NewGuid(), ["version"] = g["version"]!.DeepClone(), ["title"] = g["title"]!.DeepClone(), ["description"] = g["description"]!.DeepClone(), ["isPublished"] = g["isPublished"]!.DeepClone(), ["sharedImageUrls"] = g["sharedImageUrls"]!.DeepClone(), ["items"] = new JsonArray(g["products"]!.AsArray().Select(p => (JsonNode)new JsonObject { ["operation"] = "KEEP", ["productId"] = Pid(p!) }).ToArray()), ["removedItems"] = new JsonArray() };
string Route(int id) => $"product-groups/{id}";
async Task<JsonNode> Manage(int id) => (await Api("GET", Route(id) + "/manage", owner)).Data;
async Task<JsonNode> Put(int id, JsonNode body, int expected = 200) => (await Api("PUT", Route(id), owner, body, expected)).Data;
async Task<int[]> Counts() => new[] { await db.ProductGroups.CountAsync(g => g.StoreId == store.Id), await db.Products.CountAsync(p => p.StoreId == store.Id), await db.ProductImages.CountAsync(i => i.Product.StoreId == store.Id), await db.ProductGroupImages.CountAsync(i => i.ProductGroup.StoreId == store.Id), await db.ProductGroupMutations.CountAsync(m => m.StoreId == store.Id) };
try
{
    db.Users.AddRange(users); db.Categories.Add(category); db.Stores.AddRange(store, secondStore); await db.SaveChangesAsync();
    db.MerchantProfiles.AddRange(new MerchantProfile { UserId = owner.Id, KycStatus = "APPROVED" }, new MerchantProfile { UserId = other.Id, KycStatus = "APPROVED" }); await db.SaveChangesAsync();
    var path = $"stores/{store.Id}/product-groups";
    await Api("POST", path, body: Create(), expected: 401); await Api("GET", "product-groups/mine", expected: 401);
    await Api("POST", path, other, Create(), 403); await Api("POST", path, buyer, Create(), 403);
    foreach (var count in new[] { 1, 31 }) await Api("POST", path, owner, Create(count), 400);
    foreach (var invalid in new[] { "category", "nested", "unknown", "quantity", "duplicateImages", "emptyKey", "duplicateKey", "nullItem", "nullTitle" })
    {
        var bad = Create();
        switch (invalid) {
            case "category": bad["items"]![1]!["product"]!["categoryId"] = int.MaxValue; break;
            case "nested": bad["items"]![1]!["product"]!["details"]!["measurements"]![0]!["name"] = " "; break;
            case "unknown": bad["items"]![1]!["product"]!["details"]!["stock"] = 1; break;
            case "quantity": bad["items"]![0]!["product"]!["quantity"] = 1; break;
            case "duplicateImages": bad["sharedImageUrls"] = new JsonArray("https://example.com/a.jpg", " https://example.com/a.jpg "); break;
            case "emptyKey": bad["clientRequestId"] = Guid.Empty; break;
            case "duplicateKey": bad["items"]![1]!["clientItemId"] = bad["items"]![0]!["clientItemId"]!.DeepClone(); break;
            case "nullItem": bad["items"]![0] = null; break;
            case "nullTitle": bad["items"]![0]!["product"]!["title"] = null; break;
        }
        var before = await Counts(); await Api("POST", path, owner, bad, 400); Check((await Counts()).SequenceEqual(before), invalid + " rejected without partial writes");
    }
    var payload = Create(); var created = (await Api("POST", path, owner, payload, 201)).Data; var group = created["group"]!; var id = Id(group);
    Check(group["title"]!.GetValue<string>() == "Bài gộp" && group["products"]!.AsArray().Count == 2 && !created["replayed"]!.GetValue<bool>(), "create two independent products and trim group metadata");
    Check(group["createdAt"]!.GetValue<string>().EndsWith("Z"), "group timestamps explicitly use UTC");
    var detail = (await Api("GET", Route(id))).Data;
    Check(detail["products"]![0]!["details"]!["defects"]![0]!["imageUrls"]!.AsArray().Count == 1 && detail["products"]![0]!["details"]!["measurements"]![0]!["value"]!.GetValue<double>() == 65.5 && detail["sharedImages"]!.AsArray().Count == 2 && detail["sharedImages"]![0]!["displayOrder"]!.GetValue<int>() == 0, "reload retains child rich metadata and ordered shared images");
    Check(!detail.ToJsonString().Contains("clientItemId") && !detail.ToJsonString().Contains("payloadHash") && detail["minAvailablePrice"]!.GetValue<decimal>() == 120000, "public detail contains display data and correct minimum price");
    await Api("GET", Route(id) + "/manage", other, expected: 403);
    var retry = (await Api("POST", path, owner, payload)).Data; Check(retry["replayed"]!.GetValue<bool>() && Id(retry["group"]!) == id, "durable create replay");
    var scaled = payload.DeepClone(); scaled["items"]![0]!["product"]!["price"] = 120000.00m; await Api("POST", path, owner, scaled);
    var different = payload.DeepClone(); different["title"] = "Khác"; await Api("POST", path, owner, different, 409);
    var reusedChild = Create(); reusedChild["items"]![0]!["clientItemId"] = payload["items"]![0]!["clientItemId"]!.DeepClone(); await Api("POST", path, owner, reusedChild, 409);
    var racePayload = Create(); var race = await Task.WhenAll(Api("POST", path, owner, racePayload, 0), Api("POST", path, owner, racePayload, 0));
    Check(race.Count(r => r.Status == 201) == 1 && race.Count(r => r.Status == 200) == 1 && Id(race[0].Data["group"]!) == Id(race[1].Data["group"]!), "concurrent create retries insert once");
    var thirty = (await Api("POST", path, owner, Create(30), 201)).Data["group"]!; Check(thirty["products"]!.AsArray().Count == 30, "upper bound of 30 products supported");
    foreach (var property in new[] { "IsActive", "Role", "KycStatus" })
    {
        if (property == "IsActive") await db.Stores.Where(s => s.Id == store.Id).ExecuteUpdateAsync(s => s.SetProperty(s => s.IsActive, false));
        if (property == "Role") await db.Users.Where(u => u.Id == owner.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.Role, "CasualUser"));
        if (property == "KycStatus") await db.MerchantProfiles.Where(p => p.UserId == owner.Id).ExecuteUpdateAsync(s => s.SetProperty(p => p.KycStatus, "PENDING"));
        await Api("POST", path, owner, Create(), 403); await Put(id, Edit(await Manage(id)), 403); await Api("GET", Route(id), expected: 404);
        await db.Stores.Where(s => s.Id == store.Id).ExecuteUpdateAsync(s => s.SetProperty(s => s.IsActive, true)); await db.Users.Where(u => u.Id == owner.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.Role, "Shopper")); await db.MerchantProfiles.Where(p => p.UserId == owner.Id).ExecuteUpdateAsync(s => s.SetProperty(p => p.KycStatus, "APPROVED"));
        Check(true, "live " + property + " gates writes and public reads, owner history remains readable");
    }
    group = await Manage(id); var badKeep = Edit(group); badKeep["items"]![0]!["version"] = null; await Put(id, badKeep, 400);
    foreach (var invalid in new[] { "unknownOperation", "unknownField", "missingProduct", "nestedUnknown" })
    {
        var bad = Edit(group);
        if (invalid == "unknownOperation") bad["items"]![0]!["operation"] = "REMOVE";
        if (invalid == "unknownField") bad["items"]![0]!["quantity"] = 1;
        if (invalid is "missingProduct" or "nestedUnknown") bad["items"]![0] = new JsonObject { ["operation"] = "UPDATE", ["productId"] = Pid(group["products"]![0]!), ["version"] = group["products"]![0]!["version"]!.DeepClone(), ["product"] = invalid == "missingProduct" ? null : Product() };
        if (invalid == "nestedUnknown") bad["items"]![0]!["product"]!["details"]!["measurements"]![0]!["stock"] = 1;
        await Put(id, bad, 400);
    }
    var omitted = Edit(group); omitted["items"]!.AsArray().RemoveAt(0); await Put(id, omitted, 400);
    var outsider = Edit(group); outsider["items"]![0]!["productId"] = Pid(thirty["products"]![0]!); await Put(id, outsider, 400);
    var p0 = group["products"]![0]!; var p1 = group["products"]![1]!; var pid0 = Pid(p0); var pid1 = Pid(p1);
    await Api("DELETE", $"products/{pid0}", owner, expected: 409);
    var add = Edit(group); add["title"] = "Bài đã sửa"; add["items"]!.AsArray().Add(new JsonObject { ["operation"] = "NEW", ["clientItemId"] = Guid.NewGuid(), ["product"] = Product(160000) });
    var updated = await Put(id, add); group = updated["group"]!; var addedId = Pid(group["products"]![2]!);
    var replayAdd = await Put(id, add); Check(replayAdd["replayed"]!.GetValue<bool>() && replayAdd["group"]!["products"]!.AsArray().Count == 3, "update NEW retry does not duplicate product");
    var later = Edit(group); later["title"] = "Phiên bản mới hơn"; group = (await Put(id, later))["group"]!;
    Check(group["updatedAt"]!.GetValue<string>().EndsWith("Z") && (await Api("GET", path)).Data["items"]!.AsArray().All(g => g!["createdAt"]!.GetValue<string>().EndsWith("Z")), "updated group and discovery timestamps use UTC after SQL reload");
    var oldReplay = await Put(id, add); Check(oldReplay["group"]!["title"]!.GetValue<string>() == "Phiên bản mới hơn" && oldReplay["group"]!["products"]!.AsArray().Count == 3, "older durable update replay returns current group without reverting or duplicating");
    var oldCreateReplay = (await Api("POST", path, owner, payload)).Data; Check(oldCreateReplay["group"]!["products"]!.AsArray().Count == 3, "create replay after updates returns current group");
    var stale = Edit(group); stale["version"] = p0["version"]!.DeepClone(); await Put(id, stale, 409);
    var mutateKey = later.DeepClone(); mutateKey["title"] = "Different retry"; await Put(id, mutateKey, 409);
    var single = Product(); single["version"] = (await Api("GET", $"products/{pid0}/manage", owner)).Data["version"]!.DeepClone(); single["title"] = "Single product updated";
    await Api("PUT", $"products/{pid0}", owner, single);
    var staleChild = Edit(group); staleChild["items"]![0] = new JsonObject { ["operation"] = "UPDATE", ["productId"] = pid0, ["version"] = p0["version"]!.DeepClone(), ["product"] = Product() }; await Put(id, staleChild, 409);
    group = await Manage(id); var updateChild = Edit(group); updateChild["items"]![0] = new JsonObject { ["operation"] = "UPDATE", ["productId"] = pid0, ["version"] = group["products"]![0]!["version"]!.DeepClone(), ["product"] = Product(180000) };
    group = (await Put(id, updateChild))["group"]!; Check(group["products"]![0]!["product"]!["price"]!.GetValue<decimal>() == 180000 && Pid(group["products"]![0]!) == pid0, "group UPDATE preserves product identity");
    var detach = Edit(group); detach["items"]!.AsArray().RemoveAt(2); detach["removedItems"]!.AsArray().Add(new JsonObject { ["productId"] = addedId, ["version"] = group["products"]![2]!["version"]!.DeepClone() });
    group = (await Put(id, detach))["group"]!; var detached = await db.Products.AsNoTracking().Include(p => p.Images).SingleAsync(p => p.Id == addedId);
    Check(detached.ProductGroupId == null && detached.GroupPosition == null && detached.Status == "AVAILABLE" && detached.IsPublished && detached.Images.Count == 2 && group["products"]!.AsArray().Count == 2, "detach retains standalone product, images and publication");
    var belowMinimum = Edit(group); belowMinimum["items"]!.AsArray().RemoveAt(0); belowMinimum["removedItems"]!.AsArray().Add(new JsonObject { ["productId"] = pid0, ["version"] = group["products"]![0]!["version"]!.DeepClone() }); await Put(id, belowMinimum, 400);
    var duplicateMembership = Edit(group); duplicateMembership["items"]![1] = duplicateMembership["items"]![0]!.DeepClone(); await Put(id, duplicateMembership, 400);
    var sameKeyOtherGroup = Edit(await Manage(Id(thirty))); sameKeyOtherGroup["clientRequestId"] = add["clientRequestId"]!.DeepClone(); await Put(Id(thirty), sameKeyOtherGroup, 409);
    var sameKeyCreate = Create(); sameKeyCreate["clientRequestId"] = add["clientRequestId"]!.DeepClone(); await Api("POST", path, owner, sameKeyCreate, 409);
    // Hidden products never contribute to public counts or minimum prices.
    var publication = new JsonObject { ["isPublished"] = false, ["version"] = group["products"]![1]!["version"]!.DeepClone() };
    await Api("PATCH", $"products/{pid1}/publication", owner, publication);
    var oneVisible = (await Api("GET", Route(id))).Data;
    Check(oneVisible["products"]!.AsArray().Count == 1 && oneVisible["visibleProductCount"]!.GetValue<int>() == 1 && oneVisible["minAvailablePrice"]!.GetValue<decimal>() == 180000, "public counts and minimum exclude hidden cheaper product");
    publication["isPublished"] = true; publication["version"] = (await Api("GET", $"products/{pid1}/manage", owner)).Data["version"]!.DeepClone(); await Api("PATCH", $"products/{pid1}/publication", owner, publication);
    // SQL enforces store consistency even if bypassing the service.
    await using (var direct = new AppDbContext(options)) { direct.Products.Add(new Product { StoreId = secondStore.Id, CategoryId = category.Id, Title = "Invalid foreign group", Price = 1, ProductGroupId = id, GroupPosition = 0 }); try { await direct.SaveChangesAsync(); throw new Exception("Cross-store FK accepted"); } catch (DbUpdateException) { Check(true, "composite FK blocks cross-store membership"); } }
    // Actual escrow versus group write: one may win, but no sale snapshots may be overwritten.
    group = await Manage(id); var quote = (await Api("GET", $"Orders/quote/{pid0}", buyer)).Data;
    var orderBody = JsonSerializer.SerializeToNode(new { productId = pid0, productVersion = quote["productVersion"]!.GetValue<string>(), clientRequestId = Guid.NewGuid(), receiverName = "Group buyer", receiverPhone = "0901234567", shippingAddress = "Test address" });
    var racingEdit = Edit(group); racingEdit["items"]![0] = new JsonObject { ["operation"] = "UPDATE", ["productId"] = pid0, ["version"] = group["products"]![0]!["version"]!.DeepClone(), ["product"] = Product(190000) };
    var orderRace = await Task.WhenAll(Api("POST", "Orders/create-escrow", buyer, orderBody, 0), Api("PUT", Route(id), owner, racingEdit, 0));
    Check(orderRace.Count(r => r.Status == 200) == 1 && orderRace.Count(r => r.Status == 409) == 1, "escrow versus group price edit has one winner without deadlock failure");
    var orders = await db.OrderItems.AsNoTracking().Where(i => i.ProductId == pid0).ToListAsync(); var finalP = await db.Products.AsNoTracking().SingleAsync(p => p.Id == pid0);
    Check(orders.Count == 0 || finalP.Status == "LOCKED" && orders.Single().PriceSnapshot == finalP.Price, "order item snapshot matches locked product price");
    if (orders.Count == 0)
    {
        var freshQuote = (await Api("GET", $"Orders/quote/{pid0}", buyer)).Data;
        orderBody!["productVersion"] = freshQuote["productVersion"]!.DeepClone(); orderBody["clientRequestId"] = Guid.NewGuid();
        await Api("POST", "Orders/create-escrow", buyer, orderBody);
        orders = await db.OrderItems.AsNoTracking().Where(i => i.ProductId == pid0).ToListAsync();
    }
    Check(orders.Count == 1, "subsequent group operations are checked against a real escrow order history");
    await db.Products.Where(p => p.Id == pid0).ExecuteUpdateAsync(s => s.SetProperty(p => p.Status, "LOCKED")); await db.Products.Where(p => p.Id == pid1).ExecuteUpdateAsync(s => s.SetProperty(p => p.Status, "SOLD"));
    group = await Manage(id); var reorder = Edit(group); var first = reorder["items"]![0]!.DeepClone(); reorder["items"]![0] = reorder["items"]![1]!.DeepClone(); reorder["items"]![1] = first;
    group = (await Put(id, reorder))["group"]!; Check(Pid(group["products"]![0]!) == pid1 && group["products"]![0]!["status"]!.GetValue<string>() == "SOLD" && group["products"]![1]!["status"]!.GetValue<string>() == "LOCKED", "KEEP reorders SOLD/LOCKED without changing sale state");
    var forbidden = Edit(group); forbidden["items"]![0] = new JsonObject { ["operation"] = "UPDATE", ["productId"] = pid1, ["version"] = group["products"]![0]!["version"]!.DeepClone(), ["product"] = Product() }; await Put(id, forbidden, 409);
    var forbiddenRemove = Edit(group); forbiddenRemove["items"]!.AsArray().RemoveAt(0); forbiddenRemove["items"]!.AsArray().Add(new JsonObject { ["operation"] = "NEW", ["clientItemId"] = Guid.NewGuid(), ["product"] = Product() }); forbiddenRemove["removedItems"]!.AsArray().Add(new JsonObject { ["productId"] = pid1, ["version"] = group["products"]![0]!["version"]!.DeepClone() }); await Put(id, forbiddenRemove, 409);
    detail = (await Api("GET", Route(id))).Data; Check(detail["availableCount"]!.GetValue<int>() == 0 && detail["minAvailablePrice"] == null && detail["products"]!.AsArray().Count == 2, "sold/locked detail remains visible with null available price");
    Check(!(await Api("GET", path)).Data["items"]!.AsArray().Any(g => Id(g!) == id), "zero available group absent from discovery");
    await db.Products.Where(p => p.Id == pid0 || p.Id == pid1).ExecuteUpdateAsync(s => s.SetProperty(p => p.IsPublished, false)); await Api("GET", Route(id), expected: 404);
    await db.Products.Where(p => p.Id == pid0 || p.Id == pid1).ExecuteUpdateAsync(s => s.SetProperty(p => p.IsPublished, true));
    var hide = Edit(await Manage(id)); hide["isPublished"] = false; group = (await Put(id, hide))["group"]!; await Api("GET", Route(id), expected: 404);
    Check((await Api("GET", $"products/{pid1}")).Data["productGroupId"] == null && (await Api("GET", $"products/{pid1}/manage", owner)).Data["productGroupId"]!.GetValue<int>() == id, "hidden group link omitted publicly but retained for owner");
    var hiddenAdd = Edit(group); hiddenAdd["items"]!.AsArray().Add(new JsonObject { ["operation"] = "NEW", ["clientItemId"] = Guid.NewGuid(), ["product"] = Product() }); group = (await Put(id, hiddenAdd))["group"]!; var hiddenNew = Pid(group["products"]![2]!);
    Check((await Api("GET", $"products/{hiddenNew}")).Data["productGroupId"] == null && group["products"]![2]!["isPublished"]!.GetValue<bool>(), "NEW in hidden group remains independently published");
    Check((await Api("GET", $"stores/{store.Id}/products")).Data["items"]!.AsArray().Any(p => p!["id"]!.GetValue<int>() == hiddenNew && p["productGroupId"] == null), "hidden group does not hide standalone public product listing");
    Check((await Api("GET", $"products?categoryId={category.Id}&pageSize=24")).Data["items"]!.AsArray().Any(p => p!["id"]!.GetValue<int>() == hiddenNew && p["productGroupId"] == null), "catalog omits hidden group links without removing individual products");
    // KEEP must retain a concurrent single-product edit/publication, rather than reapplying an old snapshot.
    group = await Manage(id); var keepRace = Edit(group); keepRace["description"] = "Metadata changed concurrently";
    var singleRace = Product(210000); singleRace["version"] = group["products"]![2]!["version"]!.DeepClone(); singleRace["title"] = "Concurrent single edit";
    var keepResults = await Task.WhenAll(Api("PUT", Route(id), owner, keepRace, 0), Api("PUT", $"products/{hiddenNew}", owner, singleRace, 0));
    Check(keepResults.All(r => r.Status == 200) && (await Api("GET", $"products/{hiddenNew}")).Data["price"]!.GetValue<decimal>() == 210000, "group KEEP and single-product edit both persist without stale data overwrite");
    group = await Manage(id); keepRace = Edit(group); var hideProduct = new JsonObject { ["isPublished"] = false, ["version"] = group["products"]![2]!["version"]!.DeepClone() };
    var publicationRace = await Task.WhenAll(Api("PUT", Route(id), owner, keepRace, 0), Api("PATCH", $"products/{hiddenNew}/publication", owner, hideProduct, 0));
    Check(publicationRace.All(r => r.Status == 200) && !(await Api("GET", $"products/{hiddenNew}/manage", owner)).Data["isPublished"]!.GetValue<bool>(), "group KEEP preserves concurrent child publication change");
    var conflictGroup = Edit(await Manage(id)); var conflictSingle = Product(220000); conflictSingle["version"] = (await Api("GET", $"products/{hiddenNew}/manage", owner)).Data["version"]!.DeepClone();
    conflictGroup["items"]![2] = new JsonObject { ["operation"] = "UPDATE", ["productId"] = hiddenNew, ["version"] = conflictSingle["version"]!.DeepClone(), ["product"] = Product(230000) };
    var editRace = await Task.WhenAll(Api("PUT", Route(id), owner, conflictGroup, 0), Api("PUT", $"products/{hiddenNew}", owner, conflictSingle, 0));
    Check(editRace.Count(r => r.Status == 200) == 1 && editRace.Count(r => r.Status == 409) == 1, "group UPDATE versus single UPDATE uses child version for one winner");
    Check(await db.OrderItems.CountAsync(i => i.ProductId == pid0) == orders.Count && (orders.Count == 0 || (await db.OrderItems.AsNoTracking().SingleAsync(i => i.ProductId == pid0)).PriceSnapshot == orders[0].PriceSnapshot), "group operations preserve existing order history and financial snapshot");
    await Api("GET", "product-groups/mine?page=0", owner, expected: 400); await Api("GET", path + "?pageSize=25", expected: 400);
    Check((await Api("GET", "product-groups/mine", owner)).Data["items"]!.AsArray().Any(g => Id(g!) == id) && (await Api("GET", "product-groups/mine", other)).Data["totalCount"]!.GetValue<int>() == 0, "owner inventory paginated and scoped across publication states");
    var faultPayload = Create(); var jsonOptions = new JsonSerializerOptions(JsonSerializerDefaults.Web);
    var beforeFault = await Counts(); await using (var failing = new FailingSaveContext(options)) { try { await new ProductGroupService(failing).CreateAsync(owner.Id, store.Id, faultPayload.Deserialize<CreateProductGroupRequest>(jsonOptions)!); throw new Exception("Fault not injected"); } catch (InjectedFailure) { } }
    Check((await Counts()).SequenceEqual(beforeFault), "failure after SQL writes rolls back group/products/images/receipt");
    var faultUpdate = Edit(await Manage(id)); faultUpdate["items"]!.AsArray().Add(new JsonObject { ["operation"] = "NEW", ["clientItemId"] = Guid.NewGuid(), ["product"] = Product() }); beforeFault = await Counts();
    await using (var failing = new FailingSaveContext(options)) { try { await new ProductGroupService(failing).UpdateAsync(owner.Id, id, faultUpdate.Deserialize<UpdateProductGroupRequest>(jsonOptions)!); throw new Exception("Fault not injected"); } catch (InjectedFailure) { } }
    Check((await Counts()).SequenceEqual(beforeFault) && (await Manage(id))["version"]!.GetValue<string>() == faultUpdate["version"]!.GetValue<string>(), "update failure rolls back members and group version together");
    var duplicateUpdate = Edit(await Manage(id)); duplicateUpdate["items"]!.AsArray().Add(new JsonObject { ["operation"] = "NEW", ["clientItemId"] = Guid.NewGuid(), ["product"] = Product() });
    var updates = await Task.WhenAll(Api("PUT", Route(id), owner, duplicateUpdate, 0), Api("PUT", Route(id), owner, duplicateUpdate, 0));
    Check(updates.All(u => u.Status == 200) && updates.Count(u => u.Data["replayed"]!.GetValue<bool>()) == 1, "concurrent update retry replays before stale version check");
    group = await Manage(id); var competingA = Edit(group); var competingB = Edit(group);
    competingA["items"]!.AsArray().Add(new JsonObject { ["operation"] = "NEW", ["clientItemId"] = Guid.NewGuid(), ["product"] = Product() });
    competingB["items"]!.AsArray().Add(new JsonObject { ["operation"] = "NEW", ["clientItemId"] = Guid.NewGuid(), ["product"] = Product() });
    var competing = await Task.WhenAll(Api("PUT", Route(id), owner, competingA, 0), Api("PUT", Route(id), owner, competingB, 0));
    Check(competing.Count(r => r.Status == 200) == 1 && competing.Count(r => r.Status == 409) == 1 && (await Manage(id))["products"]!.AsArray().Count == group["products"]!.AsArray().Count + 1, "different update intents cannot silently overwrite membership or acquire new members after waiting");
    Console.WriteLine($"Product group smoke checks passed: {checks}");
}
finally
{
    var ids = users.Select(u => u.Id).ToArray(); var storeIds = new[] { store.Id, secondStore.Id };
    var orderIds = await db.Orders.Where(o => ids.Contains(o.BuyerId) || ids.Contains(o.SellerId)).Select(o => o.Id).ToArrayAsync();
    await db.Notifications.Where(n => ids.Contains(n.UserId)).ExecuteDeleteAsync();
    await db.Disputes.Where(d => orderIds.Contains(d.OrderId)).ExecuteDeleteAsync(); await db.PaymentLogs.Where(p => orderIds.Contains(p.OrderId)).ExecuteDeleteAsync(); await db.EscrowTransactions.Where(e => orderIds.Contains(e.OrderId)).ExecuteDeleteAsync(); await db.OrderItems.Where(i => orderIds.Contains(i.OrderId)).ExecuteDeleteAsync(); await db.Orders.Where(o => orderIds.Contains(o.Id)).ExecuteDeleteAsync();
    await db.ProductImages.Where(i => storeIds.Contains(i.Product.StoreId)).ExecuteDeleteAsync(); await db.Products.Where(p => storeIds.Contains(p.StoreId)).ExecuteDeleteAsync();
    await db.ProductGroupImages.Where(i => storeIds.Contains(i.ProductGroup.StoreId)).ExecuteDeleteAsync(); await db.ProductGroupMutations.Where(m => storeIds.Contains(m.StoreId)).ExecuteDeleteAsync(); await db.ProductGroups.Where(g => storeIds.Contains(g.StoreId)).ExecuteDeleteAsync();
    await db.StoreLocations.Where(l => storeIds.Contains(l.StoreId)).ExecuteDeleteAsync(); await db.Stores.Where(s => storeIds.Contains(s.Id)).ExecuteDeleteAsync(); await db.MerchantProfiles.Where(p => ids.Contains(p.UserId)).ExecuteDeleteAsync(); await db.RefreshTokens.Where(t => ids.Contains(t.UserId)).ExecuteDeleteAsync(); await db.Users.Where(u => ids.Contains(u.Id) && u.Email.EndsWith(stamp + "@example.com")).ExecuteDeleteAsync(); await db.Categories.Where(c => c.Id == category.Id).ExecuteDeleteAsync();
    Console.WriteLine("Temporary group fixtures cleaned.");
}
sealed class InjectedFailure : Exception;
sealed class FailingSaveContext(DbContextOptions<AppDbContext> options) : AppDbContext(options)
{
    public override async Task<int> SaveChangesAsync(CancellationToken ct = default) { await base.SaveChangesAsync(ct); throw new InjectedFailure(); }
}

