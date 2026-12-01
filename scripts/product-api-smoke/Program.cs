using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Doosii.DAL.Data;
using Doosii.DAL.Models;
using Doosii.DAL.Models.Store;

using var config = JsonDocument.Parse(await File.ReadAllTextAsync("../BE/Doosii.API/appsettings.json"));
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString()).Options;
await using var db = new AppDbContext(options);
using var http = new HttpClient { BaseAddress = new Uri("http://localhost:5173/api/"), Timeout = TimeSpan.FromSeconds(30) };
var stamp = Guid.NewGuid().ToString("N");
var owner = new User { Email = $"product-smoke-{stamp}@example.com", FullName = "Product smoke owner", Role = "Shopper", PasswordHash = "test-only-unused" };
var categories = new[] { "Áo test", "Quần test", "Danh mục trống test" }.Select((name, i) => new Category { Name = name, Slug = $"smoke-{stamp}-{i}" }).ToArray();
var store = new Store { Owner = owner, Name = "Shop kiểm thử sản phẩm", Address = "123 Đường test, Thủ Đức", Phone = "0901234567", Latitude = 10.86, Longitude = 106.77, IsActive = true };
var checks = 0;
void Check(bool valid, string label) { if (!valid) throw new Exception("FAIL: " + label); checks++; Console.WriteLine("PASS: " + label); }
async Task<JsonElement> Get(string path, int expected = 200) {
  using var response = await http.GetAsync(path);
  var text = await response.Content.ReadAsStringAsync();
  if ((int)response.StatusCode != expected) throw new Exception($"{path}: expected {expected}, got {(int)response.StatusCode}: {text}");
  return JsonDocument.Parse(text).RootElement.Clone();
}
var products = new List<Product>();
User? uiBuyer = null;
try {
  db.Users.Add(owner); db.Categories.AddRange(categories);
  await db.SaveChangesAsync();
  db.MerchantProfiles.Add(new MerchantProfile { UserId = owner.Id, StoreName = store.Name, Phone = store.Phone, Address = store.Address, KycStatus = "APPROVED", IdCardFrontUrl = "https://example.com/front.jpg", IdCardBackUrl = "https://example.com/back.jpg" });
  store.Locations.Add(new StoreLocation { Latitude = store.Latitude, Longitude = store.Longitude, Address = store.Address });
  db.Stores.Add(store); await db.SaveChangesAsync();
  var createdAt = DateTime.UtcNow;
  for (var i = 0; i < 17; i++) {
    var product = new Product { StoreId = store.Id, CategoryId = categories[i < 14 ? 0 : 1].Id,
      Title = $"{stamp} Sản phẩm test {i + 1:D2}", Description = "Mô tả sản phẩm từ API.\nCó nhiều dòng để kiểm tra hiển thị.", Price = 120000.5m + i,
      Size = i == 0 ? null : "M", ConditionPercent = 82, StyleTags = i % 2 == 0 ? "[\"vintage\",\"basic\"]" : "vintage,basic",
      Status = i == 15 ? "LOCKED" : i == 16 ? "SOLD" : "AVAILABLE", CreatedAt = createdAt };
    product.Images.Add(new ProductImage { ImageUrl = "http://localhost:5173/LoidForgerUser.jpg", DisplayOrder = 1 });
    product.Images.Add(new ProductImage { ImageUrl = "http://localhost:5173/YorForgerUser.jpg", DisplayOrder = 0 });
    products.Add(product);
  }
  products[1].Price = products[0].Price;
  products[0].Title += " 100% _ sale";
  var hidden = new Product { StoreId = store.Id, CategoryId = categories[0].Id, Title = $"{stamp} hidden", Price = 1, IsPublished = false };
  db.Products.Add(hidden);
  db.Products.AddRange(products); await db.SaveChangesAsync();
  var categoryResponse = (await Get("products/categories")).GetProperty("data");
  Check(categories.All(c => categoryResponse.EnumerateArray().Any(item => item.GetProperty("id").GetInt32() == c.Id && item.GetProperty("name").GetString() == c.Name)), "anonymous categories endpoint returns DB identities");
  var first = (await Get($"stores/{store.Id}/products?page=1&pageSize=12")).GetProperty("data");
  var second = (await Get($"stores/{store.Id}/products?page=2&pageSize=12")).GetProperty("data");
  Check(first.GetProperty("totalCount").GetInt32() == 15 && first.GetProperty("totalPages").GetInt32() == 2, "available inventory count excludes locked and sold");
  Check(first.GetProperty("items").GetArrayLength() == 12 && second.GetProperty("items").GetArrayLength() == 3, "server paginates 12 then 3 products");
  var firstIds = first.GetProperty("items").EnumerateArray().Select(p => p.GetProperty("id").GetInt32()).ToArray();
  var secondIds = second.GetProperty("items").EnumerateArray().Select(p => p.GetProperty("id").GetInt32()).ToArray();
  Check(firstIds.Intersect(secondIds).Count() == 0 && firstIds[0] == products[14].Id, "equal timestamps have deterministic ordering without page duplicates");
  var filtered = (await Get($"stores/{store.Id}/products?categoryId={categories[0].Id}&pageSize=12&page=2")).GetProperty("data");
  Check(filtered.GetProperty("totalCount").GetInt32() == 14 && filtered.GetProperty("items").GetArrayLength() == 2 && filtered.GetProperty("items").EnumerateArray().All(p => p.GetProperty("category").GetProperty("id").GetInt32() == categories[0].Id), "category filter applies before count and pagination");
  var empty = (await Get($"stores/{store.Id}/products?categoryId={categories[2].Id}")).GetProperty("data");
  Check(empty.GetProperty("totalCount").GetInt32() == 0 && empty.GetProperty("items").GetArrayLength() == 0, "empty category is a successful empty page");
  var catalogBase = $"products?q={stamp}";
  var catalog = (await Get(catalogBase)).GetProperty("data");
  Check(catalog.GetProperty("totalCount").GetInt32() == 15 && catalog.GetProperty("items").GetArrayLength() == 12, "anonymous global catalog excludes hidden/locked/sold products");
  var catalogIds = catalog.GetProperty("items").EnumerateArray().Select(p => p.GetProperty("id").GetInt32()).ToArray();
  var catalogNext = (await Get(catalogBase + "&page=2")).GetProperty("data");
  Check(catalogIds[0] == products[14].Id && !catalogIds.Intersect(catalogNext.GetProperty("items").EnumerateArray().Select(p => p.GetProperty("id").GetInt32())).Any(), "catalog newest sort is stable across equal timestamps and pages");
  var card = catalog.GetProperty("items")[0];
  Check(card.GetProperty("sellerId").GetInt32() == owner.Id && card.GetProperty("store").GetProperty("storeName").GetString() == store.Name && !card.TryGetProperty("version", out _) && !card.GetProperty("store").TryGetProperty("owner", out _), "catalog contains public shop identity without private metadata");
  var ascending = (await Get(catalogBase + "&sort=price-asc&pageSize=24")).GetProperty("data").GetProperty("items").EnumerateArray().ToArray();
  Check(ascending.Select(p => p.GetProperty("price").GetDecimal()).SequenceEqual(ascending.Select(p => p.GetProperty("price").GetDecimal()).Order()) && ascending[0].GetProperty("id").GetInt32() == products[1].Id, "ascending price preserves fractions with deterministic equal-price tie breaker");
  var descending = (await Get(catalogBase + "&sort=price-desc&pageSize=24")).GetProperty("data").GetProperty("items").EnumerateArray().ToArray();
  Check(descending.Select(p => p.GetProperty("price").GetDecimal()).SequenceEqual(descending.Select(p => p.GetProperty("price").GetDecimal()).OrderDescending()), "descending price sorts on the server");
  var combined = (await Get(catalogBase + $"&categoryId={categories[0].Id}&minPrice=120004.5&maxPrice=120010.5&pageSize=3&page=2&sort=price-asc")).GetProperty("data");
  Check(combined.GetProperty("totalCount").GetInt32() == 7 && combined.GetProperty("items").GetArrayLength() == 3 && combined.GetProperty("items")[0].GetProperty("id").GetInt32() == products[7].Id, "search/category/price combine before count and pagination");
  var vietnamese = (await Get($"products?q={Uri.EscapeDataString(stamp + " SẢN PHẨM")}")).GetProperty("data");
  Check(vietnamese.GetProperty("totalCount").GetInt32() == 15, "Vietnamese title search respects database case-insensitive collation");
  foreach (var term in new[] { "%", "_", "'" }) {
    var result = (await Get($"products?q={Uri.EscapeDataString(term)}&categoryId={categories[0].Id}")).GetProperty("data");
    Check(result.GetProperty("totalCount").GetInt32() == (term == "'" ? 0 : 1), "search treats wildcard/SQL punctuation as literal: " + term);
  }
  var noResults = (await Get(catalogBase + $"&categoryId={categories[2].Id}")).GetProperty("data");
  Check(noResults.GetProperty("totalCount").GetInt32() == 0 && noResults.GetProperty("totalPages").GetInt32() == 0, "catalog empty results succeed without mock fallback");
  var overflowPage = (await Get(catalogBase + "&page=1000000&pageSize=24")).GetProperty("data");
  Check(overflowPage.GetProperty("totalCount").GetInt32() == 15 && overflowPage.GetProperty("items").GetArrayLength() == 0, "out-of-range page returns count so FE can recover");
  foreach (var invalid in new[] { "page=0", "page=2147483647", "pageSize=25", "categoryId=-1", "minPrice=-1", "minPrice=100&maxPrice=1", "sort=random", "q=" + new string('a', 101) }) {
    var failure = await Get("products?" + invalid, 400);
    Check(!failure.GetProperty("success").GetBoolean(), "catalog rejects invalid filter: " + invalid.Split('=')[0]);
  }
  var referenceSlugs = new[] { "top", "bottom", "outerwear", "full-body", "footwear", "accessory" };
  var referenceIds = await db.Categories.Where(c => referenceSlugs.Contains(c.Slug)).OrderBy(c => c.Slug).Select(c => c.Id).ToListAsync();
  await CategoryReferenceData.EnsureAsync(db); await CategoryReferenceData.EnsureAsync(db);
  var repeatedIds = await db.Categories.Where(c => referenceSlugs.Contains(c.Slug)).OrderBy(c => c.Slug).Select(c => c.Id).ToListAsync();
  Check(referenceIds.Count == 6 && referenceIds.SequenceEqual(repeatedIds), "reference categories seed repeatedly without duplicates or changed identities");
  var detail = (await Get($"products/{products[0].Id}")).GetProperty("data");
  Check(detail.GetProperty("productId").GetInt32() == products[0].Id && detail.GetProperty("store").GetProperty("storeId").GetInt32() == store.Id, "detail preserves product and shop identity");
  Check(detail.GetProperty("price").GetDecimal() == products[0].Price && detail.GetProperty("size").ValueKind == JsonValueKind.Null && detail.GetProperty("conditionPercent").GetInt32() == 82, "price, missing size and percent condition are preserved");
  Check(detail.GetProperty("images")[0].GetProperty("displayOrder").GetInt32() == 0 && detail.GetProperty("images")[0].GetProperty("imageUrl").GetString()!.Contains("Yor"), "detail sorts uploaded images by display order");
  Check(!detail.GetProperty("store").TryGetProperty("owner", out _) && !detail.GetProperty("store").TryGetProperty("idCardFrontUrl", out _), "public detail has no private owner or identity documents");
  Check((await Get($"products/{products[15].Id}")).GetProperty("data").GetProperty("status").GetString() == "LOCKED", "locked detail returns its actual status");
  Check((await Get($"products/{products[16].Id}")).GetProperty("data").GetProperty("status").GetString() == "SOLD", "sold detail returns its actual status");
  await Get($"stores/{store.Id}/products?page=0", 400);
  await Get($"stores/{store.Id}/products?pageSize=25", 400);
  await Get($"stores/{store.Id}/products?categoryId=0", 400);
  Check(true, "invalid pagination and category are rejected");
  await Get("products/2147483647", 404); Check(true, "missing product returns 404");
  store.IsActive = false; await db.SaveChangesAsync();
  await Get($"products/{products[0].Id}", 404); await Get($"stores/{store.Id}/products", 404);
  Check((await Get(catalogBase)).GetProperty("data").GetProperty("totalCount").GetInt32() == 0, "inactive shop is excluded from global catalog");
  Check(true, "inactive shop hides product detail and inventory");
  store.IsActive = true; owner.Role = "Banned"; await db.SaveChangesAsync();
  await Get($"products/{products[0].Id}", 404); await Get($"stores/{store.Id}/products", 404);
  Check((await Get(catalogBase)).GetProperty("data").GetProperty("totalCount").GetInt32() == 0, "banned owner is excluded from global catalog");
  Check(true, "banned owner hides product detail and inventory");
  owner.Role = "Shopper"; var profile = await db.MerchantProfiles.SingleAsync(m => m.UserId == owner.Id); profile.KycStatus = "PENDING"; await db.SaveChangesAsync();
  await Get($"products/{products[0].Id}", 404); await Get($"stores/{store.Id}/products", 404);
  Check((await Get(catalogBase)).GetProperty("data").GetProperty("totalCount").GetInt32() == 0, "unapproved KYC is excluded from global catalog");
  Check(true, "unapproved KYC hides product detail and inventory");
  profile.KycStatus = "APPROVED"; await db.SaveChangesAsync();
  Console.WriteLine($"Product API smoke passed: {checks} checks.");
  if (args.Contains("--ui")) {
    uiBuyer = new User { Email = $"catalog-ui-{stamp}@example.com", FullName = "Người mua kiểm thử catalog", Role = "CasualUser", PasswordHash = BCrypt.Net.BCrypt.HashPassword("CatalogTest123!") };
    db.Users.Add(uiBuyer);
    foreach (var item in products) item.Title = $"Sản phẩm kiểm thử {products.IndexOf(item) + 1:D2}";
    await db.SaveChangesAsync();
    Directory.CreateDirectory(".codex-tmp");
    await File.WriteAllTextAsync(".codex-tmp/product-ui.json", JsonSerializer.Serialize(new { storeId = store.Id, productId = products[14].Id, lockedId = products[15].Id, categoryId = categories[0].Id, emptyCategoryId = categories[2].Id, buyerEmail = uiBuyer.Email, password = "CatalogTest123!" }));
    Console.WriteLine("UI fixture ready; waiting for .codex-tmp/product-ui.done.");
    var deadline = DateTime.UtcNow.AddMinutes(10);
    while (!File.Exists(".codex-tmp/product-ui.done") && DateTime.UtcNow < deadline) await Task.Delay(500);
  }
} finally {
  db.ChangeTracker.Clear();
  if (store.Id > 0) {
    var productIds = await db.Products.Where(p => p.StoreId == store.Id).Select(p => p.Id).ToListAsync();
    await db.ProductImages.Where(i => productIds.Contains(i.ProductId)).ExecuteDeleteAsync();
    await db.Products.Where(p => p.StoreId == store.Id).ExecuteDeleteAsync();
    await db.StoreLocations.Where(l => l.StoreId == store.Id).ExecuteDeleteAsync();
    await db.Stores.Where(s => s.Id == store.Id).ExecuteDeleteAsync();
  }
  if (owner.Id > 0) {
    await db.MerchantProfiles.Where(m => m.UserId == owner.Id).ExecuteDeleteAsync();
    await db.Users.Where(u => u.Id == owner.Id).ExecuteDeleteAsync();
  }
  if (uiBuyer?.Id > 0) await db.Users.Where(u => u.Id == uiBuyer.Id).ExecuteDeleteAsync();
  var categoryIds = categories.Where(c => c.Id > 0).Select(c => c.Id).ToArray();
  await db.Categories.Where(c => categoryIds.Contains(c.Id)).ExecuteDeleteAsync();
  Console.WriteLine("Temporary product smoke records removed.");
}


