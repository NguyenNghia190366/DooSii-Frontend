using Doosii.DAL.Data;
using Doosii.DAL.Models;
using Doosii.DAL.Models.Store;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

internal static class MigrationChecks
{
    public static async Task Run(DbContextOptions<AppDbContext> source)
    {
        await using var original = new AppDbContext(source);
        var builder = new SqlConnectionStringBuilder(original.Database.GetConnectionString());
        var name = "Doosii_GroupMigration_" + Guid.NewGuid().ToString("N"); builder.InitialCatalog = name;
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(builder.ConnectionString).Options;
        await using var test = new AppDbContext(options);
        try
        {
            var migrator = test.GetService<IMigrator>();
            await migrator.MigrateAsync("20261015173437_AddShopRelocationReview");
            var user = new User { Email = name + "@example.com", FullName = "Migration test", PasswordHash = "unused", Role = "Shopper" };
            var category = new Category { Name = "Migration test", Slug = "migration" };
            var store = new Store { Owner = user, Name = "Migration test" };
            var product = new Product { Store = store, Category = category, Title = "Existing product", Price = 125000, Status = "AVAILABLE" };
            product.Images.Add(new ProductImage { ImageUrl = "https://example.com/existing.jpg" });
            // After Up, seed a standalone product and verify it survives Down -> Up with its identity/data.
            await migrator.MigrateAsync("20261016052551_AddProductGroups");
            test.Products.Add(product); await test.SaveChangesAsync(); var id = product.Id;
            await migrator.MigrateAsync("20261015173437_AddShopRelocationReview");
            await migrator.MigrateAsync("20261016052551_AddProductGroups");
            test.ChangeTracker.Clear();
            var reloaded = await test.Products.Include(p => p.Images).SingleAsync(p => p.Id == id);
            if (reloaded.Title != "Existing product" || reloaded.Price != 125000 || reloaded.ProductGroupId != null || reloaded.GroupPosition != null || reloaded.Images.Count != 1)
                throw new Exception("Migration changed existing product data.");
            if (test.Database.HasPendingModelChanges()) throw new Exception("EF snapshot has pending model changes.");
            Console.WriteLine("PASS: isolated SQL migration Up -> Down -> Up preserves standalone Product identity/images/price and matches EF snapshot.");
        }
        finally
        {
            // Delete only the exact scratch database created by this test, never the application DB.
            if (builder.InitialCatalog != name || !name.StartsWith("Doosii_GroupMigration_", StringComparison.Ordinal) || name.Length != 54) throw new Exception("Unsafe scratch database cleanup target.");
            await test.Database.EnsureDeletedAsync();
            Console.WriteLine("Temporary migration database removed.");
        }
    }
}
