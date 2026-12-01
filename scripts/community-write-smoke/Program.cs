using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Security.Claims;
using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Headers;
using System.Collections.Concurrent;
using Microsoft.IdentityModel.Tokens;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Doosii.API.Controllers;
using Doosii.BLL.DTOs;
using Doosii.BLL.Exceptions;
using Doosii.BLL.Interfaces;
using Doosii.BLL.Services;
using Doosii.DAL.Data;
using Doosii.DAL.Models;
using Doosii.DAL.Models.Forum;
using Doosii.DAL.Models.Store;

using var config = JsonDocument.Parse(await File.ReadAllTextAsync(Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../../../BE/Doosii.API/appsettings.json"))));
var connection = config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString();
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(connection).Options;
await using var db = new AppDbContext(options);
var cloud = new SmokeCloud(); var failure = new SmokeSaveFailure();
var builder = WebApplication.CreateBuilder();
builder.Logging.ClearProviders(); builder.Logging.AddConsole(); builder.Logging.SetMinimumLevel(LogLevel.Warning);
builder.WebHost.UseUrls("http://127.0.0.1:0");
builder.Services.AddDbContext<AppDbContext>(o => o.UseSqlServer(connection).AddInterceptors(failure));
builder.Services.AddSingleton<ICloudinaryService>(cloud);
builder.Services.AddScoped<IPassPostService, PassPostService>(); builder.Services.AddScoped<ISpotSharingService, SpotSharingService>();
builder.Services.AddScoped<ICommunityFeedService, CommunityFeedService>(); builder.Services.AddScoped<ICommunityInteractionService, CommunityInteractionService>();
builder.Services.AddScoped<ICommentService, CommentService>(); builder.Services.AddScoped<IReactionService, ReactionService>(); builder.Services.AddScoped<IPostReportService, PostReportService>();
var jwt = config.RootElement.GetProperty("JwtSettings");
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o => o.TokenValidationParameters = new TokenValidationParameters {
    ValidateIssuer = true, ValidateAudience = true, ValidateLifetime = true, ValidateIssuerSigningKey = true,
    ValidIssuer = jwt.GetProperty("Issuer").GetString(), ValidAudience = jwt.GetProperty("Audience").GetString(),
    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.GetProperty("SecretKey").GetString()!)), ClockSkew = TimeSpan.Zero });
builder.Services.AddAuthorization();
builder.Services.AddControllers().AddApplicationPart(typeof(CommunityInteractionsController).Assembly);
await using var app = builder.Build(); app.UseAuthentication(); app.UseAuthorization(); app.MapControllers(); await app.StartAsync();
using var http = new HttpClient { BaseAddress = new Uri(app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.Single() + "/api/"), Timeout = TimeSpan.FromSeconds(45) };
var stamp = Guid.NewGuid().ToString("N");
User MakeUser(string name, string role = "CasualUser") => new() { Email = $"community-write-{name}-{stamp}@example.com", FullName = "Cộng đồng test " + name, Role = role, PasswordHash = "unused-test" };
var author = MakeUser("author"); var reader = MakeUser("reader"); var other = MakeUser("other"); var banned = MakeUser("banned", "Banned"); var admin = MakeUser("admin", "Admin"); var merchant = MakeUser("shop", "Shopper");
var users = new[] { author, reader, other, banned, admin, merchant }; var checks = 0;
void Check(bool valid, string label) { if (!valid) throw new Exception("FAIL: " + label); checks++; Console.WriteLine("PASS: " + label); }
string Token(User user) => new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(jwt.GetProperty("Issuer").GetString(), jwt.GetProperty("Audience").GetString(),
    new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()), new Claim(ClaimTypes.Role, user.Role) }, expires: DateTime.UtcNow.AddMinutes(30), signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.GetProperty("SecretKey").GetString()!)), SecurityAlgorithms.HmacSha256)));
async Task<JsonNode> Api(string method, string path, User? user = null, object? body = null, int expected = 200, int retry = 0) {
    using var request = new HttpRequestMessage(new HttpMethod(method), path);
    if (user != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(user));
    if (body != null) request.Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
    using var response = await http.SendAsync(request); var raw = await response.Content.ReadAsStringAsync();
    if ((int)response.StatusCode == 409 && expected < 400 && retry > 0) return await Api(method, path, user, body, expected, retry - 1);
    if ((int)response.StatusCode != expected) throw new Exception($"{method} {path}: expected {expected}, got {(int)response.StatusCode}: {raw}");
    return string.IsNullOrWhiteSpace(raw) ? new JsonObject() : JsonNode.Parse(raw)!["data"]?.DeepClone() ?? new JsonObject();
}
async Task<JsonNode> Post(string type, User? user, Dictionary<string, string>? values = null, int images = 1, string ext = "png", string mime = "image/png", int expected = 201) {
    using var body = new MultipartFormDataContent();
    var fields = values ?? (type == "pass" ? new Dictionary<string, string> { ["Title"] = " Áo thử ", ["Description"] = "Mô tả bài pass", ["Price"] = "125000.50", ["Size"] = "M", ["ConditionPercent"] = "80", ["StyleTags"] = "[\"basic\"]", ["AllowEscrow"] = "false" } : new() { ["Content"] = "Một địa điểm thử", ["Latitude"] = "0", ["Longitude"] = "0", ["LocationName"] = "Điểm thử" });
    foreach (var field in fields) body.Add(new StringContent(field.Value), field.Key);
    for (var i = 0; i < images; i++) { var photo = new ByteArrayContent(Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6XkAAAAASUVORK5CYII=")); photo.Headers.ContentType = new MediaTypeHeaderValue(mime); body.Add(photo, "Images", $"image{i}.{ext}"); }
    using var request = new HttpRequestMessage(HttpMethod.Post, type == "pass" ? "forum/pass-posts" : "forum/posts/spot") { Content = body };
    if (user != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(user));
    using var response = await http.SendAsync(request); var raw = await response.Content.ReadAsStringAsync();
    if ((int)response.StatusCode != expected) throw new Exception($"Post {type}: expected {expected}, got {(int)response.StatusCode}: {raw}");
    return string.IsNullOrWhiteSpace(raw) ? new JsonObject() : JsonNode.Parse(raw)!["data"]?.DeepClone() ?? new JsonObject();
}
try {
    db.Users.AddRange(users); await db.SaveChangesAsync();
    await Post("pass", null, expected: 401); await Post("spot", null, expected: 401); await Post("pass", banned, expected: 403); await Post("spot", banned, expected: 403);
    Check(cloud.Uploads == 0, "guest/banned cannot upload or create posts");
    await Post("pass", author, images: 0, expected: 400); await Post("spot", author, images: 6, expected: 400); await Post("pass", author, ext: "gif", mime: "image/gif", expected: 400);
    await Post("pass", author, new() { ["Title"] = "Áo", ["Description"] = "Mô tả", ["Price"] = "0", ["Size"] = "M" }, expected: 400);
    await Post("spot", author, new() { ["Content"] = "Một địa điểm", ["Latitude"] = "10" }, expected: 400);
    Check(cloud.Uploads == 0, "invalid images/price/incomplete coordinates fail before any upload");
    var pass = await Post("pass", author, images: 2); var passId = pass["id"]!.GetValue<int>();
    var spot = await Post("spot", author); var spotId = spot["id"]!.GetValue<int>();
    var saved = await db.PassPosts.AsNoTracking().Include(p => p.Images).SingleAsync(p => p.Id == passId);
    Check(saved.AuthorId == author.Id && saved.Title == "Áo thử" && saved.Price == 125000.5m && saved.Images.Count == 2 && saved.Images.Select(i => i.DisplayOrder).Order().SequenceEqual(new[] { 0, 1 }), "multipart PASS persists authenticated author/decimal price/image order");
    Check((await db.SpotSharingPosts.AsNoTracking().SingleAsync(p => p.Id == spotId)).Latitude == 0, "multipart SPOT persists explicit zero coordinates");
    var store = new Store { OwnerId = merchant.Id, Name = "Shop thử cộng đồng", IsActive = true };
    db.Stores.Add(store); db.MerchantProfiles.Add(new MerchantProfile { UserId = merchant.Id, StoreName = store.Name, Phone = "0901234567", Address = "Thủ Đức", KycStatus = "APPROVED", IdCardFrontUrl = "https://example.com/front.jpg", IdCardBackUrl = "https://example.com/back.jpg" }); await db.SaveChangesAsync();
    var tagged = await Post("spot", author, new() { ["Content"] = "Nhắc đến shop", ["TaggedStoreId"] = store.Id.ToString() });
    Check(tagged["taggedStore"]!["id"]!.GetValue<int>() == store.Id, "SPOT can tag real shop without direct coordinates");
    var before = cloud.Active.Count; cloud.FailAt = cloud.Uploads + 2;
    await Post("pass", author, images: 2, expected: 502); cloud.FailAt = -1;
    Check(cloud.Active.Count == before && await db.PassPosts.CountAsync(p => p.AuthorId == author.Id) == 1, "partial upload failure cleans prior image and creates no post");
    failure.FailNextPostSave = true; await Post("pass", author, expected: 500);
    Check(cloud.Active.Count == before && await db.PassPosts.CountAsync(p => p.AuthorId == author.Id) == 1, "DB save failure rolls back post and uploaded image");
    db.PassPosts.AddRange(Enumerable.Range(0, 10).Select(i => new PassPost { AuthorId = other.Id, Title = "Daily limit", Description = "Test", Price = 1, Size = "M" })); await db.SaveChangesAsync();
    var uploads = cloud.Uploads; await Post("pass", other, expected: 429); Check(cloud.Uploads == uploads, "daily limit is enforced before upload");
    // Guarantee a numeric collision without modifying any pre-existing row.
    if (!await db.SpotSharingPosts.AnyAsync(p => p.Id == passId)) {
        await db.Database.OpenConnectionAsync();
        try { await db.Database.ExecuteSqlRawAsync("SET IDENTITY_INSERT forum.SpotSharingPosts ON");
            await db.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO forum.SpotSharingPosts (Id,AuthorId,Content,Status,CreatedAt,Latitude,Longitude) VALUES ({passId},{author.Id},{"Collision spot"},{"ACTIVE"},{DateTime.UtcNow},{10m},{106m})");
        } finally { await db.Database.ExecuteSqlRawAsync("SET IDENTITY_INSERT forum.SpotSharingPosts OFF"); await db.Database.CloseConnectionAsync(); }
    } else if (!await db.SpotSharingPosts.AnyAsync(p => p.Id == passId && p.AuthorId == author.Id)) throw new Exception("Cannot safely create numeric collision fixture");
    var passPath = $"forum/posts/pass/{passId}"; var spotPath = $"forum/posts/spot/{passId}";
    db.Reactions.Add(new Reaction { PostId = passId, PostType = "LEGACY", UserId = reader.Id });
    db.Comments.Add(new Comment { PostId = passId, PostType = "LEGACY", AuthorId = reader.Id, Content = "Ambiguous legacy" }); await db.SaveChangesAsync();
    var statsPath = $"forum/interaction-summaries?keys=PASS:{passId}&keys=SPOT:{passId}";
    var initial = await Api("GET", statsPath); Check(initial.AsArray().All(row => row!["reactionCount"]!.GetValue<int>() == 0 && row["commentCount"]!.GetValue<int>() == 0), "legacy interactions are excluded from both colliding IDs");
    await Api("PUT", passPath + "/reactions", expected: 401); await Api("PUT", passPath + "/reactions", banned, expected: 403);
    await Api("PUT", passPath + "/reactions", reader); await Api("PUT", passPath + "/reactions", reader); await Api("PUT", spotPath + "/reactions", reader);
    Check(await db.Reactions.CountAsync(r => r.PostId == passId && r.PostType != "LEGACY" && r.UserId == reader.Id) == 2, "idempotent likes stay separate for same PASS/SPOT ID");
    var personalized = await Api("GET", statsPath, reader); Check(personalized.AsArray().All(row => row!["likedByMe"]!.GetValue<bool>()), "personalized summaries reflect viewer likes");
    var anonymous = await Api("GET", statsPath); Check(anonymous.AsArray().All(row => !row!["likedByMe"]!.GetValue<bool>()), "anonymous summary exposes counts without viewer state");
    await Api("DELETE", passPath + "/reactions", reader); await Api("DELETE", passPath + "/reactions", reader);
    Check(await db.Reactions.CountAsync(r => r.PostId == passId && r.PostType == "SPOT" && r.UserId == reader.Id) == 1, "repeated unlike leaves other post type untouched");
    await Task.WhenAll(Enumerable.Range(0, 2).Select(_ => Api("PUT", passPath + "/reactions", other, retry: 2)));
    Check(await db.Reactions.CountAsync(r => r.PostId == passId && r.PostType == "PASS" && r.UserId == other.Id) == 1, "concurrent like retries persist one row");
    var requestId = Guid.NewGuid(); var commentBody = new { content = " Xin chào ", clientRequestId = requestId, authorId = admin.Id };
    await Api("POST", passPath + "/comments", body: commentBody, expected: 401); await Api("POST", passPath + "/comments", banned, commentBody, 403);
    var posted = await Task.WhenAll(Api("POST", passPath + "/comments", reader, commentBody, 201, 2), Api("POST", passPath + "/comments", reader, commentBody, 201, 2));
    var commentId = posted[0]["id"]!.GetValue<int>();
    Check(commentId == posted[1]["id"]!.GetValue<int>() && posted[0]["authorId"]!.GetValue<int>() == reader.Id && posted[0]["content"]!.GetValue<string>() == "Xin chào", "comment UUID retry deduplicates and author comes from token");
    await Api("POST", passPath + "/comments", reader, new { content = "Changed", clientRequestId = requestId }, 409);
    await Api("POST", spotPath + "/comments", reader, new { content = "Cross type", parentCommentId = commentId, clientRequestId = Guid.NewGuid() }, 400);
    Check(true, "changed retry payload and cross-type parent are rejected");
    var reply = await Api("POST", passPath + "/comments", other, new { content = "Trả lời", parentCommentId = commentId, clientRequestId = Guid.NewGuid() }, 201);
    await Api("POST", passPath + "/comments", reader, new { content = "Too deep", parentCommentId = reply["id"]!.GetValue<int>(), clientRequestId = Guid.NewGuid() }, 400);
    Check(true, "comments support exactly one reply level");
    await Api("POST", passPath + "/comments", reader, new { content = " ", clientRequestId = Guid.NewGuid() }, 400);
    await Api("POST", passPath + "/comments", reader, new { content = "x".PadLeft(1001, 'x'), clientRequestId = Guid.NewGuid() }, 400);
    await Api("POST", passPath + "/comments", reader, new { content = "Missing UUID" }, 400);
    Check(true, "blank/oversized/missing-UUID comments fail validation");
    using (var invalidRequest = new HttpRequestMessage(HttpMethod.Post, passPath + "/comments")) {
        invalidRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(reader));
        invalidRequest.Content = new StringContent("{broken-json", Encoding.UTF8, "application/json");
        using var invalidResponse = await http.SendAsync(invalidRequest);
        var envelope = JsonNode.Parse(await invalidResponse.Content.ReadAsStringAsync())!;
        Check((int)invalidResponse.StatusCode == 400 && !envelope["success"]!.GetValue<bool>() && envelope["errors"]!.AsArray().Count > 0, "invalid JSON uses standard error envelope");
    }
    var spotComments = await Api("GET", spotPath + "/comments"); Check(spotComments["totalCount"]!.GetValue<int>() == 0, "PASS comments cannot leak into colliding SPOT");
    var roots = await Api("GET", passPath + "/comments?page=1&pageSize=1"); var replies = await Api("GET", passPath + $"/comments?parentId={commentId}");
    Check(roots["items"]!.AsArray().Count == 1 && replies["totalCount"]!.GetValue<int>() == 1, "root and reply lists are independently paginated");
    await Api("DELETE", passPath + $"/comments/{commentId}", other, expected: 403); await Api("DELETE", spotPath + $"/comments/{commentId}", reader, expected: 404);
    await Api("DELETE", passPath + $"/comments/{commentId}", reader);
    var tombstone = await Api("GET", passPath + "/comments"); Check(tombstone["items"]![0]!["isDeleted"]!.GetValue<bool>() && !tombstone["items"]![0]!["content"]!.GetValue<string>().Contains("Xin chào"), "soft delete hides text while preserving reply context");
    await Api("DELETE", passPath + $"/comments/{reply["id"]!.GetValue<int>()}", admin); Check(true, "admin may delete another author's comment");
    await Api("POST", passPath + "/reports", author, new { reason = "SCAM" }, 400); await Api("POST", passPath + "/reports", banned, new { reason = "SCAM" }, 403);
    var report = await Api("POST", passPath + "/reports", reader, new { reason = "SCAM", description = "Cần xem xét" }, 201); var reportId = report["id"]!.GetValue<int>();
    await Api("POST", passPath + "/reports", reader, new { reason = "SCAM" }, 409); await Api("POST", passPath + "/reports", other, new { reason = "INVALID" }, 400);
    Check(true, "report rejects self/banned/duplicate/invalid reason");
    var spotReport = await Api("POST", spotPath + "/reports", reader, new { reason = "OTHER" }, 201); Check(spotReport["postType"]!.GetValue<string>() == "SPOT", "same user can report both colliding post identities");
    await Api("GET", "forum/moderation/reports", reader, expected: 403); await Api("GET", $"forum/moderation/reports/{reportId}/post", reader, expected: 403);
    var queue = await Api("GET", "forum/moderation/reports?status=PENDING&pageSize=50", admin);
    Check(queue["items"]!.AsArray().Any(r => r!["id"]!.GetValue<int>() == reportId), "admin queue contains submitted report");
    var preview = await Api("GET", $"forum/moderation/reports/{reportId}/post", admin); Check(preview["images"]!.AsArray().Count == 2 && preview["content"]!.GetValue<string>() == "Mô tả bài pass", "admin can inspect full content and images before decision");
    await Api("PUT", $"forum/moderation/reports/{reportId}/resolve", reader, new { action = "HIDE_POST" }, 403);
    await Api("PUT", $"forum/moderation/reports/{reportId}/resolve", admin, new { action = "BAN_AUTHOR" }, 400);
    await Api("PUT", $"forum/moderation/reports/{reportId}/resolve", admin, new { action = "HIDE_POST", adminNote = "Vi phạm" });
    await Api("GET", $"forum/pass-posts/{passId}", expected: 404); await Api("GET", passPath + "/comments", expected: 404); await Api("PUT", passPath + "/reactions", reader, expected: 404);
    await Api("GET", $"forum/posts/spot/{passId}");
    Check((await Api("GET", statsPath)).AsArray().Count == 1, "hiding PASS removes public reads/interactions while matching SPOT stays public");
    await Api("GET", $"forum/moderation/reports/{reportId}/post", admin);
    await Api("PUT", $"forum/moderation/reports/{reportId}/resolve", admin, new { action = "DISMISS" }, 409);
    await Api("PUT", $"forum/moderation/reports/{spotReport["id"]!.GetValue<int>()}/resolve", admin, new { action = "DISMISS" });
    Check(true, "resolved report cannot be processed again; dismiss keeps SPOT public");
    foreach (var route in new[] { $"forum/posts/{passId}/comments", $"forum/posts/{passId}/reactions" }) await Api("GET", route, expected: 404);
    Check(true, "ambiguous legacy interaction endpoints are disabled");
    foreach (var query in new[] { "page=0", "page=2147483647", "status=INVALID" }) await Api("GET", "forum/moderation/reports?" + query, admin, expected: 400);
    Check(true, "admin queue validates filters and bounds pagination");
    Console.WriteLine($"Community write checks passed: {checks}");
} finally {
    var userIds = users.Select(u => u.Id).ToArray();
    var commentIds = await db.Comments.Where(c => userIds.Contains(c.AuthorId)).Select(c => c.Id).ToListAsync();
    await db.Comments.Where(c => userIds.Contains(c.AuthorId) && c.ParentCommentId != null).ExecuteDeleteAsync();
    await db.Comments.Where(c => userIds.Contains(c.AuthorId)).ExecuteDeleteAsync();
    await db.Reactions.Where(r => userIds.Contains(r.UserId)).ExecuteDeleteAsync();
    await db.PostReports.Where(r => userIds.Contains(r.ReporterId)).ExecuteDeleteAsync();
    await db.SpotSharingPosts.Where(p => userIds.Contains(p.AuthorId)).ExecuteDeleteAsync();
    await db.PassPosts.Where(p => userIds.Contains(p.AuthorId)).ExecuteDeleteAsync();
    await db.Stores.Where(s => userIds.Contains(s.OwnerId)).ExecuteDeleteAsync();
    await db.MerchantProfiles.Where(m => userIds.Contains(m.UserId)).ExecuteDeleteAsync();
    await db.Users.Where(u => userIds.Contains(u.Id) && u.Email.EndsWith(stamp + "@example.com")).ExecuteDeleteAsync();
    await app.StopAsync(); Console.WriteLine("Temporary community write fixtures cleaned; no external uploads performed.");
}

sealed class SmokeSaveFailure : SaveChangesInterceptor {
    public bool FailNextPostSave;
    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default) {
        if (FailNextPostSave && eventData.Context!.ChangeTracker.Entries<PassPost>().Any(e => e.State == EntityState.Added)) { FailNextPostSave = false; throw new InvalidOperationException("Injected DB failure"); }
        return ValueTask.FromResult(result);
    }
}
sealed class SmokeCloud : ICloudinaryService {
    public bool IsConfigured => true;
    public int Uploads; public int FailAt = -1;
    public ConcurrentDictionary<string, bool> Active = new();
    public async Task<ImageUploadResult> UploadImageAsync(IFormFile file, string subFolder = "") {
        var call = Interlocked.Increment(ref Uploads);
        if (call == FailAt) throw new ServiceException(502, "Injected upload failure", "UPLOAD_FAILED");
        await file.CopyToAsync(Stream.Null); var id = "community-smoke/" + Guid.NewGuid(); Active[id] = true;
        return new ImageUploadResult { PublicId = id, SecureUrl = "http://localhost:5173/LoidForgerUser.jpg" };
    }
    public async Task<List<ImageUploadResult>> UploadImagesAsync(IList<IFormFile> files, string subFolder = "") { var result = new List<ImageUploadResult>(); foreach (var file in files) result.Add(await UploadImageAsync(file, subFolder)); return result; }
    public Task DeleteImageAsync(string publicId) { Active.TryRemove(publicId, out _); return Task.CompletedTask; }
}


