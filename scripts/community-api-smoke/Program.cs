using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Doosii.DAL.Data;
using Doosii.DAL.Models;
using Doosii.DAL.Models.Forum;

using var config = JsonDocument.Parse(await File.ReadAllTextAsync("../BE/Doosii.API/appsettings.json"));
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString()).Options;
await using var db = new AppDbContext(options);
using var http = new HttpClient { BaseAddress = new Uri("http://localhost:5173/api/"), Timeout = TimeSpan.FromSeconds(30) };
var stamp = Guid.NewGuid().ToString("N");
var author = new User { Email = $"community-smoke-{stamp}@example.com", FullName = "Thành viên kiểm thử", Role = "CasualUser", PasswordHash = "unused-test-only" };
var banned = new User { Email = $"community-banned-{stamp}@example.com", FullName = "Tác giả bị khóa", Role = "Banned", PasswordHash = "unused-test-only" };
var posts = new List<PassPost>();
var spots = new List<SpotSharingPost>();
var checks = 0;
void Check(bool valid, string label) { if (!valid) throw new Exception("FAIL: " + label); checks++; Console.WriteLine("PASS: " + label); }
async Task<JsonElement> Get(string path, int status = 200) {
    using var response = await http.GetAsync(path);
    var body = await response.Content.ReadAsStringAsync();
    if ((int)response.StatusCode != status) throw new Exception($"{path}: expected {status}, got {(int)response.StatusCode}: {body}");
    return JsonDocument.Parse(body).RootElement.Clone();
}
try {
    db.Users.AddRange(author, banned); await db.SaveChangesAsync();
    var created = DateTime.UtcNow.AddMinutes(1);
    for (var i = 0; i < 15; i++) {
        var post = new PassPost { AuthorId = author.Id, Title = $"Kiểm thử {stamp} {i}", Description = "Mô tả từ BE\nDòng thứ hai", Price = 120000.5m, Size = "M", ConditionPercent = 80,
            StyleTags = i % 2 == 0 ? JsonSerializer.Serialize(new[] { stamp, "basic" }) : stamp + ",basic", CreatedAt = created };
        post.Images.Add(new PostImage { ImageUrl = "http://localhost:5173/YorForgerUser.jpg", DisplayOrder = 1 });
        post.Images.Add(new PostImage { ImageUrl = "http://localhost:5173/LoidForgerUser.jpg", DisplayOrder = 0 });
        posts.Add(post);
    }
    posts.Add(new PassPost { AuthorId = author.Id, Title = "Hidden", Description = "Hidden", Price = 1, Status = "HIDDEN", StyleTags = stamp, CreatedAt = created });
    posts.Add(new PassPost { AuthorId = author.Id, Title = "Locked", Description = "Locked", Price = 1, Status = "LOCKED", StyleTags = stamp, CreatedAt = created });
    posts.Add(new PassPost { AuthorId = banned.Id, Title = "Banned", Description = "Banned", Price = 1, StyleTags = stamp, CreatedAt = created });
    posts.Add(new PassPost { AuthorId = author.Id, Title = "Substring", Description = "No exact match", Price = 1, StyleTags = stamp + "-other", CreatedAt = created });
    spots.Add(new SpotSharingPost { AuthorId = author.Id, Content = "Địa điểm gần", LocationName = "Điểm kiểm thử", Latitude = 10m, Longitude = 106m, CreatedAt = created });
    spots.Add(new SpotSharingPost { AuthorId = author.Id, Content = "Địa điểm xa", Latitude = 20m, Longitude = 106m, CreatedAt = created });
    spots.Add(new SpotSharingPost { AuthorId = author.Id, Content = "Hidden spot", Latitude = 10m, Longitude = 106m, Status = "HIDDEN", CreatedAt = created });
    db.PassPosts.AddRange(posts); db.SpotSharingPosts.AddRange(spots); await db.SaveChangesAsync();
    var first = (await Get($"forum/feed?tab=by-style&style={stamp}&pageSize=12")).GetProperty("data");
    var second = (await Get($"forum/feed?tab=by-style&style={stamp}&pageSize=12&page=2")).GetProperty("data");
    Check(first.GetProperty("totalItems").GetInt32() == 15 && first.GetProperty("totalPages").GetInt32() == 2, "style filter counts exact JSON/CSV tags and excludes hidden/locked/banned");
    Check(first.GetProperty("items").GetArrayLength() == 12 && second.GetProperty("items").GetArrayLength() == 3, "server paginates 12 then 3");
    var ids = first.GetProperty("items").EnumerateArray().Select(p => p.GetProperty("postId").GetInt32()).ToArray();
    Check(ids[0] == posts[14].Id && !ids.Intersect(second.GetProperty("items").EnumerateArray().Select(p => p.GetProperty("postId").GetInt32())).Any(), "equal timestamps use stable IDs across pages");
    Check(first.GetProperty("items").EnumerateArray().All(p => p.GetProperty("postType").GetString() == "PASS"), "style feed contains PASS only");
    var newest = (await Get("forum/feed?tab=newest&pageSize=50")).GetProperty("data").GetProperty("items").EnumerateArray().ToArray();
    Check(newest.Any(p => p.GetProperty("postType").GetString() == "PASS" && p.GetProperty("postId").GetInt32() == posts[0].Id) && newest.Any(p => p.GetProperty("postType").GetString() == "SPOT" && p.GetProperty("postId").GetInt32() == spots[0].Id), "anonymous mixed feed contains both typed identities");
    var detail = (await Get($"forum/pass-posts/{posts[0].Id}")).GetProperty("data");
    Check(detail.GetProperty("price").GetDecimal() == 120000.5m && detail.GetProperty("images")[0].GetProperty("displayOrder").GetInt32() == 0, "PASS detail retains decimal price and sorted images");
    Check(detail.GetProperty("author").GetProperty("fullName").GetString() == author.FullName && !detail.GetProperty("author").TryGetProperty("email", out _), "detail exposes public author fields only");
    await Get($"forum/pass-posts/{posts[16].Id}");
    var spot = (await Get($"forum/posts/spot/{spots[0].Id}")).GetProperty("data");
    Check(spot.GetProperty("locationName").GetString() == "Điểm kiểm thử", "SPOT detail resolves dedicated endpoint");
    var near = (await Get("forum/feed?tab=near-you&lat=10&lng=106&radiusKm=1&pageSize=50")).GetProperty("data").GetProperty("items").EnumerateArray().ToArray();
    Check(near.All(p => p.GetProperty("postType").GetString() == "SPOT") && near.Any(p => p.GetProperty("postId").GetInt32() == spots[0].Id) && !near.Any(p => p.GetProperty("postId").GetInt32() == spots[1].Id), "near-you returns nearby SPOT only");
    Check(near.First(p => p.GetProperty("postId").GetInt32() == spots[0].Id).GetProperty("distanceKm").GetDouble() == 0, "distance zero remains valid");
    foreach (var post in new[] { posts[15], posts[17] }) await Get($"forum/pass-posts/{post.Id}", 404);
    await Get($"forum/posts/spot/{spots[2].Id}", 404);
    Check(true, "hidden/banned details return 404");
    await Get("forum/pass-posts/2147483647", 404); await Get("forum/posts/spot/2147483647", 404);
    Check(true, "missing typed details return 404");
    foreach (var invalid in new[] { "page=0", "page=2147483647", "pageSize=0", "tab=invalid", "tab=by-style", "tab=near-you", "tab=near-you&lat=91&lng=106", "tab=near-you&lat=10&lng=106&radiusKm=2" }) await Get("forum/feed?" + invalid, 400);
    Check(true, "invalid page/filter/location inputs return 400");
    var empty = (await Get("forum/feed?tab=by-style&style=" + stamp + "-missing")).GetProperty("data");
    Check(empty.GetProperty("totalItems").GetInt32() == 0 && empty.GetProperty("items").GetArrayLength() == 0, "empty search succeeds without mock fallback");
    var outOfRange = (await Get($"forum/feed?tab=by-style&style={stamp}&page=1000000")).GetProperty("data");
    Check(outOfRange.GetProperty("totalItems").GetInt32() == 15 && outOfRange.GetProperty("items").GetArrayLength() == 0, "out-of-range page retains count for FE recovery");
    Console.WriteLine($"Community HTTP checks passed: {checks}");
} finally {
    await db.SpotSharingPosts.Where(p => p.AuthorId == author.Id || p.AuthorId == banned.Id).ExecuteDeleteAsync();
    await db.PassPosts.Where(p => p.AuthorId == author.Id || p.AuthorId == banned.Id).ExecuteDeleteAsync();
    await db.Users.Where(u => u.Email == author.Email || u.Email == banned.Email).ExecuteDeleteAsync();
    Console.WriteLine("Temporary community fixtures cleaned.");
}

