using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Security.Claims;
using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Headers;
using Microsoft.IdentityModel.Tokens;
using Microsoft.EntityFrameworkCore;
using Doosii.DAL.Data;
using Doosii.DAL.Models;
using Doosii.DAL.Models.Store;
using Doosii.DAL.Models.Order;

using var config = JsonDocument.Parse(await File.ReadAllTextAsync("../BE/Doosii.API/appsettings.json"));
var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(config.RootElement.GetProperty("ConnectionStrings").GetProperty("DefaultConnection").GetString()).Options;
await using var db = new AppDbContext(options);
using var http = new HttpClient { BaseAddress = new Uri("http://localhost:5173/api/"), Timeout = TimeSpan.FromSeconds(45) };


var stamp = Guid.NewGuid().ToString("N");
User MakeUser(string name,string role) => new() { Email=$"event-smoke-{name}-{stamp}@example.com", FullName="Sự kiện thử "+name, Role=role, PasswordHash=args.Contains("--ui")?BCrypt.Net.BCrypt.HashPassword("EventTest123!"):"unused-test-only" };
var seller=MakeUser("seller","Shopper");var other=MakeUser("other","Shopper");var buyer=MakeUser("buyer","CasualUser");var users=new[]{seller,other,buyer};
var store=new Store{Owner=seller,Name="Shop sự kiện thử",Address="Địa chỉ giả lập",IsActive=true};var otherStore=new Store{Owner=other,Name="Shop khác thử",IsActive=true};
var profiles=new[]{new MerchantProfile{User=seller,StoreName="Shop thử",Phone="0901234567",Address="Địa chỉ thử",KycStatus="APPROVED"},new MerchantProfile{User=other,StoreName="Shop khác",Phone="0901234567",Address="Địa chỉ thử",KycStatus="APPROVED"}};
var order=new Order{Buyer=buyer,Seller=seller,ProductPrice=300000,ShippingFee=20000,EscrowFee=7500,TotalAmount=327500,Status=OrderStatus.CompletedReleased,CompletedAt=DateTime.UtcNow.AddDays(-3),ReceiverName="Test",ReceiverPhone="0901234567",ShippingAddress="Địa chỉ thử"};
order.EscrowTransactions.Add(new EscrowTransaction{Amount=327500,Status=EscrowStatus.Released});
var notices=new FakeNotices();var checks=0;
void Check(bool valid,string text){if(!valid)throw new Exception("FAIL: "+text);checks++;Console.WriteLine("PASS: "+text);}
string Token(User user) {
    var jwt = config.RootElement.GetProperty("JwtSettings");
    return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(jwt.GetProperty("Issuer").GetString(), jwt.GetProperty("Audience").GetString(),
        new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()), new Claim(ClaimTypes.Role, user.Role) }, expires: DateTime.UtcNow.AddMinutes(30), signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.GetProperty("SecretKey").GetString()!)), SecurityAlgorithms.HmacSha256)));
}
async Task<JsonNode> Api(string method, string path, User? user = null, object? body = null, int expected = 200) {
    using var request = new HttpRequestMessage(new HttpMethod(method), path);
    if (user != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(user));
    if (body != null) request.Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
    using var response = await http.SendAsync(request); var raw = await response.Content.ReadAsStringAsync();
    if (expected == 0) { if ((int)response.StatusCode is not (200 or 400 or 409)) throw new Exception($"Unexpected concurrent response: {(int)response.StatusCode}: {raw}"); return JsonValue.Create((int)response.StatusCode)!; }
    if ((int)response.StatusCode != expected) throw new Exception($"{method} {path}: expected {expected}, got {(int)response.StatusCode}: {raw}");
    return string.IsNullOrWhiteSpace(raw) ? new JsonObject() : JsonNode.Parse(raw)!["data"]?.DeepClone() ?? new JsonObject();
}

Doosii.BLL.DTOs.CreateAnnouncementRequest Body(Guid? id=null,int? shopId=null,string? title=null) => new(){StoreId=shopId??store.Id,Title=title??"Buổi khui kiện thử",Description="Dữ liệu giả lập kiểm thử",EventTime=DateTime.UtcNow.Date.AddDays(2).AddHours(2),ClientRequestId=id??Guid.NewGuid(),ExpectedFee=50000,PaymentMethod="WALLET"};
async Task<Doosii.BLL.DTOs.AnnouncementResponse> Create(int userId,Doosii.BLL.DTOs.CreateAnnouncementRequest body){await using var context=new AppDbContext(options);return await new Doosii.BLL.Services.AnnouncementService(context,new Doosii.BLL.Services.WalletService(context,Microsoft.Extensions.Logging.Abstractions.NullLogger<Doosii.BLL.Services.WalletService>.Instance),notices,Microsoft.Extensions.Logging.Abstractions.NullLogger<Doosii.BLL.Services.AnnouncementService>.Instance).CreateAnnouncementAsync(userId,body);}
async Task Reject(Func<Task> action,int status){try{await action();throw new Exception("Expected rejection "+status);}catch(Doosii.BLL.Exceptions.ServiceException ex)when(ex.StatusCode==status){}catch(ArgumentException)when(status==400){}}
async Task<decimal> Balance(){await using var context=new AppDbContext(options);return (await new Doosii.BLL.Services.WalletService(context,Microsoft.Extensions.Logging.Abstractions.NullLogger<Doosii.BLL.Services.WalletService>.Instance).GetSellerWalletAsync(seller.Id)).AvailableBalance;}
try {
 db.Users.AddRange(users);await db.SaveChangesAsync();db.MerchantProfiles.AddRange(profiles);db.Stores.AddRange(store,otherStore);db.Orders.Add(order);await db.SaveChangesAsync();
 await Api("GET","seller/announcements",expected:401);await Api("GET","seller/announcements/options",buyer,expected:403);
 await Api("GET","seller/announcements",buyer,expected:403);await Api("GET","announcements/upcoming?storeId=0",expected:400);
 Check(true,"HTTP guest, current role and public store filter validation");
 var optionsDto=await Api("GET","seller/announcements/options",seller);
 Check(optionsDto["broadcastFee"]!.GetValue<decimal>()==50000&&optionsDto["remainingToday"]!.GetValue<int>()==2,"fee and quota come from server options");
 await Reject(()=>Create(buyer.Id,Body()),403);await Reject(()=>Create(other.Id,Body()),403);
 await Reject(()=>Create(other.Id,Body(shopId:otherStore.Id)),409);
 var invalid=Body();invalid.PaymentMethod="PAYOS";await Reject(()=>Create(seller.Id,invalid),400);
 invalid=Body();invalid.Title=" ";await Reject(()=>Create(seller.Id,invalid),400);
 invalid=Body();invalid.EventTime=DateTime.UtcNow.AddHours(-1);await Reject(()=>Create(seller.Id,invalid),400);
 invalid=Body();invalid.BannerUrl="https://user:password@example.com/a";await Reject(()=>Create(seller.Id,invalid),400);
 invalid=Body();invalid.ExpectedFee=1;await Reject(()=>Create(seller.Id,invalid),400);
 invalid=Body();invalid.ClientRequestId=Guid.Empty;await Reject(()=>Create(seller.Id,invalid),400);
 Check(await Balance()==312500,"invalid content/payment/fee/identity and insufficient funds never charge wallet");
 await db.Stores.Where(s=>s.Id==store.Id).ExecuteUpdateAsync(s=>s.SetProperty(s=>s.IsActive,false));await Reject(()=>Create(seller.Id,Body()),403);
 await db.Stores.Where(s=>s.Id==store.Id).ExecuteUpdateAsync(s=>s.SetProperty(s=>s.IsActive,true));
 await db.MerchantProfiles.Where(p=>p.UserId==seller.Id).ExecuteUpdateAsync(s=>s.SetProperty(p=>p.KycStatus,"PENDING"));await Reject(()=>Create(seller.Id,Body()),403);
 await db.MerchantProfiles.Where(p=>p.UserId==seller.Id).ExecuteUpdateAsync(s=>s.SetProperty(p=>p.KycStatus,"APPROVED"));
 Check(true,"inactive or unapproved shop cannot publish");
 var body=Body();var created=await Task.WhenAll(Create(seller.Id,body),Create(seller.Id,body));
 Check(created[0].Id==created[1].Id&&await Balance()==262500&&notices.Calls==1,"concurrent retries create one event, one fee and one notification call");
 var changed=Body(body.ClientRequestId,title:"Nội dung khác");await Reject(()=>Create(seller.Id,changed),409);
 Check(await Balance()==262500,"request ID cannot be reused for a different payload");
 var own=await Api("GET","seller/announcements",seller);var publicList=await Api("GET",$"announcements/upcoming?storeId={store.Id}");
 Check(own.AsArray().Any(a=>a!["id"]!.GetValue<int>()==created[0].Id)&&publicList.AsArray().Any(a=>a!["id"]!.GetValue<int>()==created[0].Id)&&(await Api("GET","seller/announcements",other)).AsArray().Count==0,"event survives HTTP reload; public shop discovery and private history are scoped");
 if(args.Contains("--ui")){
  await File.WriteAllTextAsync(".codex-tmp/event-ui.json",JsonSerializer.Serialize(new{sellerEmail=seller.Email,password="EventTest123!",storeId=store.Id}));Console.WriteLine("UI fixture ready. Press Enter to clean up.");await Task.Run(()=>Console.ReadLine());return;
 }
 notices.Throw=true;var second=await Create(seller.Id,Body());
 Check(second.Id!=created[0].Id&&await Balance()==212500,"notification failure after commit does not fail or reverse the saved event");
 await Reject(()=>Create(seller.Id,Body()),409);
 Check((await Api("GET","seller/announcements/options",seller))["remainingToday"]!.GetValue<int>()==0&&await Balance()==212500,"daily limit enforced without extra charge");
 await db.Stores.Where(s=>s.Id==store.Id).ExecuteUpdateAsync(s=>s.SetProperty(s=>s.IsActive,false));
 Check((await Api("GET",$"announcements/upcoming?storeId={store.Id}")).AsArray().Count==0,"inactive shops are removed from public events");
 await db.Stores.Where(s=>s.Id==store.Id).ExecuteUpdateAsync(s=>s.SetProperty(s=>s.IsActive,true));
 await db.Users.Where(u=>u.Id==seller.Id).ExecuteUpdateAsync(s=>s.SetProperty(u=>u.Role,"Banned"));
 await Api("GET","seller/announcements",seller,expected:403);await Reject(()=>Create(seller.Id,Body()),403);
 Check((await Api("GET",$"announcements/upcoming?storeId={store.Id}")).AsArray().Count==0,"banned seller is rejected despite old JWT and hidden publicly");
 await db.Users.Where(u=>u.Id==seller.Id).ExecuteUpdateAsync(s=>s.SetProperty(u=>u.Role,"Shopper"));
 await db.BaleAnnouncements.Where(a=>a.SellerId==seller.Id).ExecuteUpdateAsync(s=>s.SetProperty(a=>a.CreatedAt,DateTime.UtcNow.AddDays(-1)));
 async Task<int> SpendEvent(){try{await Create(seller.Id,Body());return 200;}catch(Doosii.BLL.Exceptions.ServiceException ex){return ex.StatusCode;}}
 async Task<int> SpendWithdraw(){try{await using var context=new AppDbContext(options);await new Doosii.BLL.Services.WalletService(context,Microsoft.Extensions.Logging.Abstractions.NullLogger<Doosii.BLL.Services.WalletService>.Instance).CreateWithdrawalRequestAsync(seller.Id,new(){Amount=200000,BankName="Ngân hàng thử",AccountNumber="001234",AccountHolder="TEST",ClientRequestId=Guid.NewGuid()});return 200;}catch(Doosii.BLL.Exceptions.ServiceException ex){return ex.StatusCode;}}
 var race=await Task.WhenAll(SpendEvent(),SpendWithdraw());
 Check(race.Order().SequenceEqual(new[]{200,409}),"event fee and withdrawal share wallet lock; concurrent spend cannot overdraw");
 Check(await db.Notifications.CountAsync(n=>n.Type=="EVENT_TEST_DO_NOT_SEND")==0,"all notification delivery is substituted with test double; no real broadcast sent");
 Console.WriteLine($"Announcement checks passed: {checks}");
} finally {
 var userIds=users.Select(u=>u.Id).ToArray();
 await db.BaleAnnouncements.Where(a=>userIds.Contains(a.SellerId)).ExecuteDeleteAsync();await db.WithdrawalRequests.Where(w=>userIds.Contains(w.UserId)).ExecuteDeleteAsync();
 await db.EscrowTransactions.Where(e=>e.OrderId==order.Id).ExecuteDeleteAsync();await db.Orders.Where(o=>o.Id==order.Id).ExecuteDeleteAsync();
 await db.Stores.Where(s=>s.Id==store.Id||s.Id==otherStore.Id).ExecuteDeleteAsync();await db.MerchantProfiles.Where(p=>userIds.Contains(p.UserId)).ExecuteDeleteAsync();
 await db.Users.Where(u=>userIds.Contains(u.Id)&&u.Email.EndsWith(stamp+"@example.com")).ExecuteDeleteAsync();
 Console.WriteLine("Temporary event fixtures cleaned. No broadcast, bank transfer or cloud upload performed.");
}
class FakeNotices:Doosii.BLL.Interfaces.INotificationService {
 public int Calls;public bool Throw;
 public Task BroadcastNotificationAsync(string title,string message,string type,string? targetUrl=null){Interlocked.Increment(ref Calls);if(Throw)throw new Exception("Simulated transport failure");if(targetUrl?.StartsWith("/shop/")!=true)throw new Exception("Wrong target");return Task.CompletedTask;}
 public Task<Doosii.BLL.DTOs.NotificationDto> SendNotificationAsync(int u,string t,string m,string ty,string? targetUrl=null)=>throw new NotSupportedException();
 public Task<List<Doosii.BLL.DTOs.NotificationDto>> GetUserNotificationsAsync(int u,bool? unreadOnly=null)=>throw new NotSupportedException();
 public Task<int> GetUnreadCountAsync(int u)=>throw new NotSupportedException();public Task MarkAsReadAsync(int n,int u)=>throw new NotSupportedException();public Task MarkAllAsReadAsync(int u)=>throw new NotSupportedException();
}
