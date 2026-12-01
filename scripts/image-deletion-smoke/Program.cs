using System.Net;
using System.Net.Http.Json;
using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.AspNetCore.Http;
using Doosii.DAL.Data;
using Doosii.DAL.Models;
using Doosii.DAL.Models.Store;
using Doosii.DAL.Models.Order;
using Doosii.BLL.DTOs;
using Doosii.BLL.Interfaces;
using Doosii.BLL.Services;
using Doosii.BLL.Exceptions;

var configuration = new ConfigurationBuilder().AddJsonFile(Path.GetFullPath("../BE/Doosii.API/appsettings.json"))
    .AddInMemoryCollection(new Dictionary<string, string?> { ["Cloudinary:CloudName"] = "deletion-fixture", ["Cloudinary:Folder"] = "doosii" }).Build();
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(configuration.GetConnectionString("DefaultConnection")).Options;
await using var db = new AppDbContext(options);
var prefix = "delete-" + Guid.NewGuid().ToString("N");
var owner = new User { Email = prefix + "@example.com", FullName = "Deletion fixture", PasswordHash = BCrypt.Net.BCrypt.HashPassword("TemporaryFixture1!"), Role = "Shopper" };
var other = new User { Email = prefix + "-other@example.com", FullName = "Other fixture", PasswordHash = "unused", Role = "CasualUser" };
var store = new Store { Owner = owner, Name = "Deletion fixture" };
Product? product = null;
var cloud = new FakeCloud();
UploadedImageService Service(AppDbContext context) => new(context, cloud, configuration, NullLogger<UploadedImageService>.Instance);
var service = Service(db);
var checks = 0;
using var http = new HttpClient { BaseAddress = new Uri(Environment.GetEnvironmentVariable("IMAGE_DELETION_API") ?? "http://localhost:5173") };
var checkHttp = Environment.GetEnvironmentVariable("IMAGE_DELETION_API") != null;
void Check(bool value, string label) { if (!value) throw new Exception(label); checks++; Console.WriteLine("PASS: " + label); }
ImageUploadResult Image(string name) {
    var id = "doosii/products/" + prefix + "-" + name;
    var url = "https://res.cloudinary.com/deletion-fixture/image/upload/v1/" + id + ".png";
    return new() { PublicId = id, Url = url, SecureUrl = url };
}
async Task<bool> Denied(Func<Task> operation, string code) {
    try { await operation(); return false; } catch (ServiceException ex) { return ex.ErrorCode == code; }
}
try {
    db.Users.AddRange(owner, other); db.Stores.Add(store); await db.SaveChangesAsync();
    var category = await db.Categories.AsNoTracking().FirstAsync();
    product = new Product { StoreId = store.Id, CategoryId = category.Id, Title = "Image deletion fixture", Price = 10000 };
    db.Products.Add(product); await db.SaveChangesAsync();
    var first = Image("new"); await service.RegisterAsync(owner.Id, [first]);
    Check(await db.UploadedImages.AnyAsync(i => i.PublicId == first.PublicId && i.OwnerId == owner.Id), "upload registration records the owner");
    Check(await Denied(() => service.DeleteAsync(other.Id, first.PublicId), "IMAGE_NOT_FOUND") && cloud.Calls == 0, "another user cannot delete or reach cloud");
    var reference = new ProductImage { ProductId = product.Id, ImageUrl = first.Url };
    db.ProductImages.Add(reference); await UploadedImageGuard.SaveChangesAsync(db);
    Check(await Denied(() => service.DeleteAsync(owner.Id, first.PublicId), "IMAGE_IN_USE") && cloud.Calls == 0, "attached product image cannot be deleted");
    if (checkHttp) {
        var path = "/api/uploads/" + first.PublicId;
        Check((await http.DeleteAsync(path)).StatusCode == HttpStatusCode.Unauthorized, "HTTP deletion requires authentication");
        var login = await http.PostAsJsonAsync("/api/Auth/login", new { email = owner.Email, password = "TemporaryFixture1!" });
        login.EnsureSuccessStatusCode();
        using var body = JsonDocument.Parse(await login.Content.ReadAsStringAsync());
        http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body.RootElement.GetProperty("data").GetProperty("token").GetString());
        Check((await http.DeleteAsync(path)).StatusCode == HttpStatusCode.Conflict, "HTTP catch-all publicId route rejects an image in use");
        var foreign = Image("foreign"); await service.RegisterAsync(other.Id, [foreign]);
        Check((await http.DeleteAsync("/api/uploads/" + foreign.PublicId)).StatusCode == HttpStatusCode.NotFound, "HTTP endpoint denies another account's image before cloud deletion");
        var resolution = await http.PostAsJsonAsync("/api/uploads/resolve", new { urls = new[] { "https://evil.example/image.png" } });
        Check(resolution.StatusCode == HttpStatusCode.OK, "HTTP resolve endpoint accepts its JSON contract");
    }

    db.ProductImages.Remove(reference); await db.SaveChangesAsync();
    await service.DeleteAsync(owner.Id, first.PublicId); await service.DeleteAsync(owner.Id, first.PublicId);
    Check(cloud.Calls == 1 && await db.UploadedImages.AnyAsync(i => i.PublicId == first.PublicId && i.State == "DELETED" && i.DeletedAt != null), "detached image deletes once and repeated deletion is idempotent");
    if (checkHttp) Check((await http.DeleteAsync("/api/uploads/" + first.PublicId)).StatusCode == HttpStatusCode.OK, "HTTP repeated deletion returns success without an external cloud request");
    await using (var staleDb = new AppDbContext(options)) {
        staleDb.ProductImages.Add(new() { ProductId = product.Id, ImageUrl = first.Url });
        var rejected = false; try { await UploadedImageGuard.SaveChangesAsync(staleDb); } catch (InvalidOperationException) { rejected = true; }
        Check(rejected && !await db.ProductImages.AnyAsync(i => i.ImageUrl == first.Url), "stale form cannot reattach a deleted image");
    }
    var legacy = Image("legacy");
    var legacyReference = new ProductImage { ProductId = product.Id, ImageUrl = legacy.Url };
    db.ProductImages.Add(legacyReference); await db.SaveChangesAsync();
    Check((await service.ResolveAsync(other.Id, [legacy.Url])).Count == 0 && (await service.ResolveAsync(owner.Id, ["https://evil.example/image.png", legacy.Url])).Single().PublicId == legacy.PublicId,
        "legacy resolution requires current ownership and configured cloud URL");
    db.ProductImages.Remove(legacyReference); await db.SaveChangesAsync();
    product.DetailsJson = System.Text.Json.JsonSerializer.Serialize(new { sizeGuideUrl = legacy.Url });
    await UploadedImageGuard.SaveChangesAsync(db);
    Check(await Denied(() => service.DeleteAsync(owner.Id, legacy.PublicId), "IMAGE_IN_USE"), "JSON size guide or defect reference retains image");
    product.DetailsJson = null; await db.SaveChangesAsync();
    other.AvatarUrl = legacy.Url; await UploadedImageGuard.SaveChangesAsync(db);
    Check(await Denied(() => service.DeleteAsync(owner.Id, legacy.PublicId), "IMAGE_IN_USE"), "reference on another user's record retains shared image");
    other.AvatarUrl = null; await db.SaveChangesAsync();
    var order = new Order { BuyerId = other.Id, SellerId = owner.Id, ReceiverName = "Fixture", ReceiverPhone = "0900000000", ShippingAddress = "Fixture", Status = OrderStatus.Cancelled };
    db.Orders.Add(order); await db.SaveChangesAsync();
    var snapshot = new OrderItem { OrderId = order.Id, ProductId = product.Id, ProductNameSnapshot = product.Title, ThumbnailSnapshot = legacy.Url };
    db.OrderItems.Add(snapshot); await UploadedImageGuard.SaveChangesAsync(db);
    Check(await Denied(() => service.DeleteAsync(owner.Id, legacy.PublicId), "IMAGE_IN_USE"), "order thumbnail snapshot retains image after removal from product");
    db.OrderItems.Remove(snapshot); db.Orders.Remove(order); await db.SaveChangesAsync();
    cloud.Fail = true;
    var failed = false; try { await service.DeleteAsync(owner.Id, legacy.PublicId); } catch (ServiceException ex) { failed = ex.ErrorCode == "DELETE_FAILED"; }
    Check(failed && await db.UploadedImages.AsNoTracking().AnyAsync(i => i.PublicId == legacy.PublicId && i.State == "DELETING"), "cloud failure retains retryable deletion state");
    cloud.Fail = false; await service.DeleteAsync(owner.Id, legacy.PublicId);
    Check(await db.UploadedImages.AsNoTracking().AnyAsync(i => i.PublicId == legacy.PublicId && i.State == "DELETED"), "cloud failure can be retried safely");
    var concurrent = Image("concurrent"); await service.RegisterAsync(owner.Id, [concurrent]);
    cloud.Entered = new(TaskCreationOptions.RunContinuationsAsynchronously); cloud.Release = new(TaskCreationOptions.RunContinuationsAsynchronously);
    await using var deleteDb = new AppDbContext(options);
    var deleting = Service(deleteDb).DeleteAsync(owner.Id, concurrent.PublicId);
    await cloud.Entered.Task.WaitAsync(TimeSpan.FromSeconds(10));
    await using (var writeDb = new AppDbContext(options)) {
        writeDb.ProductImages.Add(new() { ProductId = product.Id, ImageUrl = concurrent.Url });
        var rejected = false; try { await UploadedImageGuard.SaveChangesAsync(writeDb); } catch (InvalidOperationException) { rejected = true; }
        Check(rejected, "image cannot be attached while cloud deletion is in flight");
    }
    cloud.Release.SetResult(); await deleting;
    Console.WriteLine($"PASS: {checks} local SQL/service checks; no external cloud requests.");
} finally {
    cloud.Release?.TrySetResult();
    db.ChangeTracker.Clear();
    var userIds = new[] { owner.Id, other.Id };
    await db.OrderItems.Where(i => userIds.Contains(i.Order.BuyerId) || userIds.Contains(i.Order.SellerId)).ExecuteDeleteAsync();
    await db.Orders.Where(i => userIds.Contains(i.BuyerId) || userIds.Contains(i.SellerId)).ExecuteDeleteAsync();
    if (product != null) { await db.ProductImages.Where(i => i.ProductId == product.Id).ExecuteDeleteAsync(); await db.Products.Where(p => p.Id == product.Id).ExecuteDeleteAsync(); }
    await db.UploadedImages.Where(i => userIds.Contains(i.OwnerId)).ExecuteDeleteAsync();
    await db.Stores.Where(s => s.Id == store.Id).ExecuteDeleteAsync();
    await db.Users.Where(u => userIds.Contains(u.Id)).ExecuteDeleteAsync();
    Console.WriteLine("Temporary image deletion fixture removed.");
}

sealed class FakeCloud : ICloudinaryService {
    public bool IsConfigured => true;
    public int Calls; public bool Fail;
    public TaskCompletionSource? Entered; public TaskCompletionSource? Release;
    public async Task DeleteImageAsync(string publicId) {
        Calls++;
        if (Fail) throw new ServiceException(502, "Simulated cloud failure", "DELETE_FAILED");
        if (Entered != null) { Entered.TrySetResult(); await Release!.Task; }
    }
    public Task<ImageUploadResult> UploadImageAsync(IFormFile file, string subFolder = "") => throw new NotSupportedException();
    public Task<List<ImageUploadResult>> UploadImagesAsync(IList<IFormFile> files, string subFolder = "") => throw new NotSupportedException();
}
