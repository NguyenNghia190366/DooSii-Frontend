using System.Text;
using System.Text.Json;
using System.Security.Claims;
using System.IdentityModel.Tokens.Jwt;
using Microsoft.IdentityModel.Tokens;
using Microsoft.EntityFrameworkCore;
using Doosii.DAL.Data;
using Doosii.DAL.Models;
using Doosii.DAL.Models.Forum;

using var config = JsonDocument.Parse(await File.ReadAllTextAsync("../BE/Doosii.API/appsettings.json"));
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString()).Options;
await using var db = new AppDbContext(options);
var stamp = Guid.NewGuid().ToString("N");
var users = new[] { "buyer", "seller", "outsider", "banned" }.Select(name => new User {
    Email = $"realtime-{name}-{stamp}@example.com", FullName = "SignalR test " + name,
    Role = name == "banned" ? "Banned" : name == "seller" ? "Shopper" : "CasualUser",
    PasswordHash = BCrypt.Net.BCrypt.HashPassword(Guid.NewGuid().ToString())
}).ToArray();
var conversations = new List<Conversation>();
var directory = ".codex-tmp/step51";
string Token(int id, string role, DateTime expires) {
    var jwt = config.RootElement.GetProperty("JwtSettings");
    return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(jwt.GetProperty("Issuer").GetString(), jwt.GetProperty("Audience").GetString(),
        new[] { new Claim(ClaimTypes.NameIdentifier, id.ToString()), new Claim(ClaimTypes.Role, role) }, expires: expires,
        signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.GetProperty("SecretKey").GetString()!)), SecurityAlgorithms.HmacSha256)));
}
try {
    db.Users.AddRange(users); await db.SaveChangesAsync();
    var conversation = new Conversation { BuyerId = users[0].Id, SellerId = users[1].Id };
    var closed = new Conversation { BuyerId = users[0].Id, SellerId = users[1].Id, IsClosed = true };
    conversations.AddRange(new[] { conversation, closed }); db.Conversations.AddRange(conversations); await db.SaveChangesAsync();
    var notifications = Enumerable.Range(1, 3).Select(index => new Doosii.DAL.Models.Notification.Notification {
        UserId = users[0].Id, Title = "Realtime fixture " + index, Message = "Temporary notification", Type = "SYSTEM", CreatedAt = DateTime.UtcNow,
    }).ToArray();
    db.Notifications.AddRange(notifications); await db.SaveChangesAsync();
    Directory.CreateDirectory(directory);
    File.Delete(directory + "/fixture.done");
    await File.WriteAllTextAsync(directory + "/fixture.json", JsonSerializer.Serialize(new {
        conversationId = conversation.Id, closedConversationId = closed.Id,
        notificationIds = notifications.Select(n => n.Id),
        users = users.Select(u => new { id = u.Id, role = u.Role, token = Token(u.Id, u.Role, DateTime.UtcNow.AddMinutes(20)) }),
        expiredToken = Token(users[0].Id, users[0].Role, DateTime.UtcNow.AddMinutes(-1)),
        missingUserToken = Token(int.MaxValue, "CasualUser", DateTime.UtcNow.AddMinutes(20)),
        shortToken = Token(users[0].Id, users[0].Role, DateTime.UtcNow.AddSeconds(25)),
    }));
    Console.WriteLine("SignalR fixture ready (no orders, payments, or uploads).");
    var deadline = DateTime.UtcNow.AddMinutes(12);
    while (!File.Exists(directory + "/fixture.done") && DateTime.UtcNow < deadline) await Task.Delay(500);
} finally {
    db.ChangeTracker.Clear();
    var ids = users.Where(u => u.Id > 0).Select(u => u.Id).ToArray();
    await db.Notifications.Where(n => ids.Contains(n.UserId)).ExecuteDeleteAsync();
    await db.Conversations.Where(c => ids.Contains(c.BuyerId) || ids.Contains(c.SellerId)).ExecuteDeleteAsync();
    await db.Users.Where(u => ids.Contains(u.Id)).ExecuteDeleteAsync();
    File.Delete(directory + "/fixture.json"); File.Delete(directory + "/fixture.done");
    Console.WriteLine("Temporary SignalR fixture removed.");
}
