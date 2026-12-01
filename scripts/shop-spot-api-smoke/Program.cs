using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Doosii.DAL.Data;
using Doosii.DAL.Models;
using Doosii.DAL.Models.Forum;
using Doosii.DAL.Models.Store;

using var config = JsonDocument.Parse(await File.ReadAllTextAsync("../BE/Doosii.API/appsettings.json"));
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString()).Options;
await using var db = new AppDbContext(options);
using var client = new HttpClient { BaseAddress = new Uri("http://localhost:5173"), Timeout = TimeSpan.FromSeconds(20) };
var stamp = Guid.NewGuid().ToString("N");
var users = Enumerable.Range(0, 6).Select(i => new User { Email = $"spot54-{stamp}-{i}@example.com", FullName = "SPOT test", Role = i < 4 ? "Shopper" : i == 5 ? "Banned" : "CasualUser", PasswordHash = BCrypt.Net.BCrypt.HashPassword(Guid.NewGuid().ToString()) }).ToArray();
var stores = new List<Store>();
int checks = 0;
void Check(bool condition, string label) { if (!condition) throw new Exception(label); Console.WriteLine("PASS: " + label); checks++; }
async Task<JsonElement> Get(string path) { using var response = await client.GetAsync(path); response.EnsureSuccessStatusCode(); using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync()); return json.RootElement.GetProperty("data").Clone(); }
try {
    db.Users.AddRange(users); await db.SaveChangesAsync();
    for (var i = 0; i < 4; i++) {
        db.MerchantProfiles.Add(new MerchantProfile { UserId = users[i].Id, StoreName = "SPOT fixture", Phone = "0900000000", Address = "Test", KycStatus = i == 3 ? "PENDING" : "APPROVED" });
        stores.Add(new Store { OwnerId = users[i].Id, Name = "SPOT fixture " + i, IsActive = i != 2 });
    }
    db.Stores.AddRange(stores); await db.SaveChangesAsync();
    var at = DateTime.UtcNow;
    var posts = Enumerable.Range(0, 13).Select(i => new SpotSharingPost { AuthorId = users[4].Id, TaggedStoreId = stores[0].Id, Content = "SPOT fixture " + i, CreatedAt = at }).ToList();
    posts[12].Images.Add(new SpotImage { ImageUrl = "https://example.com/spot-test.jpg", DisplayOrder = 0 });
    db.SpotSharingPosts.AddRange(posts);
    db.SpotSharingPosts.AddRange(
        new SpotSharingPost { AuthorId = users[4].Id, TaggedStoreId = stores[0].Id, Status = "HIDDEN", Content = "Hidden" },
        new SpotSharingPost { AuthorId = users[5].Id, TaggedStoreId = stores[0].Id, Content = "Banned author" },
        new SpotSharingPost { AuthorId = users[4].Id, TaggedStoreId = stores[1].Id, Content = "Other shop" },
        new SpotSharingPost { AuthorId = users[4].Id, Latitude = 0, Longitude = 0, Content = "Coordinates only" });
    await db.SaveChangesAsync();
    var endpoint = $"/api/stores/{stores[0].Id}/spot-posts";
    var first = await Get(endpoint + "?page=1&pageSize=12");
    Check(first.GetProperty("totalCount").GetInt32() == 13 && first.GetProperty("items").GetArrayLength() == 12, "only active tagged posts from allowed authors are listed");
    var second = await Get(endpoint + "?page=2&pageSize=12");
    var ids = first.GetProperty("items").EnumerateArray().Concat(second.GetProperty("items").EnumerateArray()).Select(p => p.GetProperty("id").GetInt32()).ToArray();
    Check(ids.SequenceEqual(posts.Select(p => p.Id).OrderDescending()) && ids.Distinct().Count() == 13, "equal timestamps paginate deterministically with no duplicates or missing rows");
    Check(first.GetProperty("items")[0].GetProperty("thumbnailUrl").GetString() == "https://example.com/spot-test.jpg" && first.GetProperty("items")[0].GetProperty("totalImages").GetInt32() == 1, "summary retains cover image and image count");
    var detail = await Get($"/api/forum/posts/spot/{posts[12].Id}");
    Check(detail.GetProperty("taggedStore").GetProperty("id").GetInt32() == stores[0].Id, "summary opens the existing public SPOT detail endpoint");
    foreach (var store in stores.Skip(2)) { using var response = await client.GetAsync($"/api/stores/{store.Id}/spot-posts"); Check((int)response.StatusCode == 404, "inactive or unapproved shop is not exposed"); }
    using (var huge = await client.GetAsync(endpoint + "?page=2147483647")) Check((int)huge.StatusCode == 400, "oversized page rejected before SQL offset overflow");
    var empty = await Get(endpoint + "?page=3&pageSize=12"); Check(empty.GetProperty("items").GetArrayLength() == 0 && empty.GetProperty("totalCount").GetInt32() == 13, "out-of-range page is empty without losing total count");
    Console.WriteLine($"Shop SPOT smoke passed: {checks} checks.");
} finally {
    db.ChangeTracker.Clear();
    var ids = users.Where(u => u.Id > 0).Select(u => u.Id).ToArray();
    await db.SpotImages.Where(image => ids.Contains(image.SpotPost.AuthorId)).ExecuteDeleteAsync();
    await db.SpotSharingPosts.Where(post => ids.Contains(post.AuthorId)).ExecuteDeleteAsync();
    await db.Stores.Where(store => ids.Contains(store.OwnerId)).ExecuteDeleteAsync();
    await db.MerchantProfiles.Where(profile => ids.Contains(profile.UserId)).ExecuteDeleteAsync();
    await db.Users.Where(user => ids.Contains(user.Id)).ExecuteDeleteAsync();
    Console.WriteLine("Temporary shop SPOT fixture removed.");
}
