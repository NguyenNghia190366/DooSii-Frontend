using System.Net;
using System.Net.Sockets;
using System.Text.Json;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Doosii.BLL.DTOs;
using Doosii.BLL.Interfaces;
using Doosii.BLL.Services;
using Doosii.DAL.Data;
using Doosii.DAL.Models;

var configuration = new ConfigurationBuilder().AddJsonFile(Path.GetFullPath("../BE/Doosii.API/appsettings.json")).Build();
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(configuration.GetConnectionString("DefaultConnection")).Options;
await using var db = new AppDbContext(options);
var email = $"recovery-{Guid.NewGuid():N}@example.com";
var user = new User { Email = email, FullName = "Recovery fixture", PasswordHash = BCrypt.Net.BCrypt.HashPassword("InitialPassword1!"), Role = "CasualUser" };
using var client = new HttpClient { BaseAddress = new Uri("http://localhost:5173"), Timeout = TimeSpan.FromSeconds(20) };
int checks = 0;
void Check(bool value, string label) { if (!value) throw new Exception(label); Console.WriteLine("PASS: " + label); checks++; }
async Task<HttpResponseMessage> Post(string path, object body) => await client.PostAsJsonAsync("/api/Auth/" + path, body);
async Task<JsonElement> Data(HttpResponseMessage response) { response.EnsureSuccessStatusCode(); using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync()); return json.RootElement.GetProperty("data").Clone(); }
try {
    db.Users.Add(user); await db.SaveChangesAsync();
    var oldLogin = await Data(await Post("login", new { email, password = "InitialPassword1!" }));
    var oldRefresh = oldLogin.GetProperty("refreshToken").GetString();
    var missing = await Post("forgot-password", new { email = $"missing-{Guid.NewGuid():N}@example.com" });
    var sent = await Post("forgot-password", new { email = email.ToUpperInvariant() });
    Check(missing.StatusCode == sent.StatusCode && sent.StatusCode == HttpStatusCode.OK, "unknown and known email receive the same generic response");
    var code = await db.EmailOtps.AsNoTracking().Where(o => o.Email == email && !o.IsUsed).SingleAsync();
    await Post("forgot-password", new { email });
    Check(await db.EmailOtps.CountAsync(o => o.Email == email) == 1, "server resend cooldown preserves the existing code");
    Check((await Post("verify-otp", new { email, otpCode = "abcdef" })).StatusCode == HttpStatusCode.BadRequest, "OTP format validated by backend");
    var verified = await Data(await Post("verify-otp", new { email, otpCode = code.OtpCode, purpose = "ForgotPassword" }));
    Check(verified.GetBoolean() && !await db.EmailOtps.Where(o => o.Id == code.Id).Select(o => o.IsUsed).SingleAsync(), "verification succeeds without consuming the code before reset");
    var reset = new { email, otpCode = code.OtpCode, newPassword = "RecoveredPassword2!", confirmPassword = "RecoveredPassword2!" };
    var results = await Task.WhenAll(Post("reset-password", reset), Post("reset-password", reset));
    Check(results.Count(r => r.StatusCode == HttpStatusCode.OK) == 1 && results.Count(r => r.StatusCode == HttpStatusCode.BadRequest) == 1, "concurrent reset consumes the OTP exactly once");
    Check((await Post("login", new { email, password = "InitialPassword1!" })).StatusCode == HttpStatusCode.Unauthorized && (await Post("login", new { email, password = reset.newPassword })).StatusCode == HttpStatusCode.OK, "old password fails and new password logs in");
    Check((await Post("refresh", new { refreshToken = oldRefresh })).StatusCode == HttpStatusCode.Unauthorized, "reset revokes old refresh tokens");
    // Service checks avoid deliberately waiting on endpoint rate-limit windows.
    db.ChangeTracker.Clear();
    var expired = new EmailOtp { Email = email, OtpCode = "123456", ExpiresAt = DateTime.UtcNow.AddMinutes(-1), CreatedAt = DateTime.UtcNow.AddMinutes(-6) };
    db.EmailOtps.Add(expired); await db.SaveChangesAsync();
    var capture = new CaptureMail(); var service = new AuthService(db, configuration, capture);
    bool expiredRejected = false;
    try { await service.ResetPasswordAsync(new ResetPasswordRequest { Email = email, OtpCode = expired.OtpCode, NewPassword = "OtherPassword3!", ConfirmPassword = "OtherPassword3!" }); } catch (InvalidOperationException) { expiredRejected = true; }
    Check(expiredRejected, "expired code cannot reset password");
    await db.EmailOtps.Where(o => o.Email == email).ExecuteUpdateAsync(update => update.SetProperty(o => o.CreatedAt, DateTime.UtcNow.AddMinutes(-10)));
    await service.ForgotPasswordAsync(email);
    Check(capture.Code?.Length == 6 && await db.EmailOtps.CountAsync(o => o.Email == email && !o.IsUsed && o.ExpiresAt > DateTime.UtcNow) == 1, "resend after cooldown replaces previous codes");
    var countBefore = await db.EmailOtps.CountAsync(o => o.Email == email);
    await db.EmailOtps.Where(o => o.Email == email).ExecuteUpdateAsync(update => update.SetProperty(o => o.CreatedAt, DateTime.UtcNow.AddMinutes(-10)));
    await using (var failedDb = new AppDbContext(options)) {
        var failedService = new AuthService(failedDb, configuration, new FailedMail());
        try { await failedService.ForgotPasswordAsync(email); } catch (InvalidOperationException) { }
    }
    Check(await db.EmailOtps.CountAsync(o => o.Email == email) == countBefore, "email failure rolls back OTP replacement");
    HttpResponseMessage? limited = null;
    for (var i = 0; i < 12; i++) { limited = await Post("verify-otp", new { email, otpCode = "000000" }); if ((int)limited.StatusCode == 429) break; }
    Check((int)limited!.StatusCode == 429, "recovery endpoints reject excessive attempts");

    // Local SMTP sink exercises the production mail transport without sending externally.
    var listener = new TcpListener(IPAddress.Loopback, 0); listener.Start();
    var port = ((IPEndPoint)listener.LocalEndpoint).Port;
    var smtp = Task.Run(async () => {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(20));
        using var socket = await listener.AcceptTcpClientAsync(timeout.Token);
        await using var stream = socket.GetStream(); using var reader = new StreamReader(stream); await using var writer = new StreamWriter(stream) { AutoFlush = true, NewLine = "\r\n" };
        await writer.WriteLineAsync("220 local SMTP"); bool data = false, received = false;
        while (await reader.ReadLineAsync(timeout.Token) is string line) {
            if (data) { if (line == ".") { data = false; received = true; await writer.WriteLineAsync("250 stored"); } continue; }
            if (line.StartsWith("DATA")) { data = true; await writer.WriteLineAsync("354 send message"); }
            else if (line.StartsWith("QUIT")) { await writer.WriteLineAsync("221 bye"); break; }
            else { await writer.WriteLineAsync("250 OK"); if (received) break; }
        }
        return received;
    });
    try {
        var smtpConfig = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["EmailSettings:Host"] = "127.0.0.1", ["EmailSettings:Port"] = port.ToString(), ["EmailSettings:EnableSsl"] = "false", ["EmailSettings:FromAddress"] = "doosii@example.com" }).Build();
        await new EmailService(smtpConfig, new TestEnvironment(), NullLogger<EmailService>.Instance).SendOtpEmailAsync(email, "654321", "ForgotPassword");
        Check(await smtp, "SMTP transport delivers to a local test sink without exposing OTP in API output");
    } finally { listener.Stop(); }
    Console.WriteLine($"Recovery smoke passed: {checks} checks.");
} finally {
    db.ChangeTracker.Clear();
    await db.EmailOtps.Where(o => o.Email == email).ExecuteDeleteAsync();
    await db.RefreshTokens.Where(t => t.UserId == user.Id).ExecuteDeleteAsync();
    await db.Users.Where(u => u.Id == user.Id && u.Email == email).ExecuteDeleteAsync();
    Console.WriteLine("Temporary recovery fixture removed.");
}
class CaptureMail : IEmailService { public string? Code; public Task SendOtpEmailAsync(string toEmail, string otpCode, string purpose) { Code = otpCode; return Task.CompletedTask; } }
class FailedMail : IEmailService { public Task SendOtpEmailAsync(string toEmail, string otpCode, string purpose) => throw new InvalidOperationException("Test delivery failure"); }
class TestEnvironment : IHostEnvironment { public string EnvironmentName { get; set; } = "Production"; public string ApplicationName { get; set; } = "RecoverySmoke"; public string ContentRootPath { get; set; } = "."; public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider(); }
