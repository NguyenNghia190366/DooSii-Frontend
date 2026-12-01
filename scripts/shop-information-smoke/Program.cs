using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Doosii.DAL.Data;
using Doosii.DAL.Models;
using Doosii.DAL.Models.Store;
using Doosii.BLL.DTOs;
using Doosii.BLL.Services;

void Check(bool condition, string label) { if (!condition) throw new Exception(label); Console.WriteLine("PASS: " + label); }
var json = new JsonSerializerOptions(JsonSerializerDefaults.Web);
foreach (var field in new[] { "address", "latitude", "longitude", "ownerId" }) {
    try { JsonSerializer.Deserialize<UpdateStoreRequest>("{\"name\":\"Shop\",\"" + field + "\":null}", json); throw new Exception("Accepted forbidden field " + field); }
    catch (JsonException) { Console.WriteLine("PASS: rejected " + field); }
}
using var config = JsonDocument.Parse(await File.ReadAllTextAsync("../BE/Doosii.API/appsettings.json"));
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString()).Options;
await using var db = new AppDbContext(options);
await using var transaction = await db.Database.BeginTransactionAsync();
try {
    var stamp = Guid.NewGuid().ToString("N");
    var owner = new User { Email = $"shop-edit-{stamp}@example.com", FullName = "Test", Role = "Shopper", PasswordHash = "unused" };
    var store = new Store { Owner = owner, Name = "Before", Address = "Old address", Latitude = 10, Longitude = 106 };
    store.Locations.Add(new StoreLocation { Address = "Location address", Latitude = 11, Longitude = 107 });
    db.Stores.Add(store); await db.SaveChangesAsync();
    var service = new StoreService(db);
    var request = new UpdateStoreRequest { Name = "  Updated  ", Description = " Intro ", Phone = "0901234567", OpeningHours = " 08:00–20:00 " };
    try { await service.UpdateStoreAsync(-1, store.Id, request); throw new Exception("Accepted non-owner"); } catch (UnauthorizedAccessException) { Console.WriteLine("PASS: denied non-owner"); }
    await service.UpdateStoreAsync(owner.Id, store.Id, request);
    db.ChangeTracker.Clear();
    var saved = await service.GetMyStoreAsync(owner.Id);
    Check(saved.Name == "Updated" && saved.Description == "Intro" && saved.Phone == "0901234567" && saved.OpeningHours == "08:00–20:00", "fresh DB read preserves trimmed business fields");
    Check(saved.Address == "Old address" && saved.Latitude == 10 && saved.Longitude == 106 && saved.Locations.Single().Address == "Location address" && saved.Locations.Single().Latitude == 11 && saved.Locations.Single().Longitude == 107, "store and map locations remain unchanged");
    foreach (var invalid in new[] { new UpdateStoreRequest { Name = "   " }, new UpdateStoreRequest { Name = "X", Phone = "abc" }, new UpdateStoreRequest { Name = new string('a', 201) }, new UpdateStoreRequest { Name = "X", Description = new string('a', 2001) }, new UpdateStoreRequest { Name = "X", OpeningHours = new string('a', 501) } }) {
        try { await service.UpdateStoreAsync(owner.Id, store.Id, invalid); throw new Exception("Accepted invalid data"); } catch (ArgumentException) { Console.WriteLine("PASS: rejected invalid business data"); }
    }
    await service.UpdateStoreAsync(owner.Id, store.Id, new UpdateStoreRequest { Name = "Minimal", Description = "", Phone = "", OpeningHours = "" });
    db.ChangeTracker.Clear(); Check((await service.GetMyStoreAsync(owner.Id)).Name == "Minimal", "optional fields can be cleared");
} finally { await transaction.RollbackAsync(); Console.WriteLine("Temporary fixtures rolled back."); }
