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


var stamp=Guid.NewGuid().ToString("N");
User MakeUser(string name,string role)=>new(){Email=$"analytics-smoke-{name}-{stamp}@example.com",FullName="Thống kê thử "+name,Role=role,PasswordHash=args.Contains("--ui")?BCrypt.Net.BCrypt.HashPassword("AnalyticsTest123!"):"unused-test-only"};
var admin=MakeUser("admin","Admin");var buyer=MakeUser("buyer","CasualUser");var seller=MakeUser("seller","Shopper");var unverified=MakeUser("unverified","Shopper");var banned=MakeUser("banned","Banned");var legacy=MakeUser("legacy","User");var users=new[]{admin,buyer,seller,unverified,banned,legacy};
var profiles=new[]{new MerchantProfile{User=seller,KycStatus="APPROVED"},new MerchantProfile{User=unverified,KycStatus="PENDING"},new MerchantProfile{User=banned,KycStatus="APPROVED"}};
var stores=new[]{new Store{Owner=seller,Name="Shop thống kê thử",IsActive=true},new Store{Owner=unverified,Name="Shop chưa duyệt thử",IsActive=true},new Store{Owner=banned,Name="Shop khóa thử",IsActive=true}};
var orders=new List<Order>();int checks=0;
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
try {
 db.Users.AddRange(users);await db.SaveChangesAsync();
 await Api("GET","Admin/analytics",expected:401);await Api("GET","Admin/analytics",seller,expected:403);
 await db.Users.Where(u=>u.Id==admin.Id).ExecuteUpdateAsync(s=>s.SetProperty(u=>u.Role,"CasualUser"));await Api("GET","Admin/analytics",admin,expected:403);
 await db.Users.Where(u=>u.Id==admin.Id).ExecuteUpdateAsync(s=>s.SetProperty(u=>u.Role,"Admin"));
 Check(true,"analytics denies guest, non-admin and stale admin JWT");
 var baseline=await Api("GET","Admin/analytics",admin);
 db.MerchantProfiles.AddRange(profiles);db.Stores.AddRange(stores);await db.SaveChangesAsync();
 string[] statuses={OrderStatus.PendingPayment,OrderStatus.EscrowHolding,OrderStatus.InTransit,OrderStatus.CompletedReleased,OrderStatus.Disputed,OrderStatus.Refunded,OrderStatus.Cancelled,OrderStatus.CompletedReleased};
 for(var i=0;i<statuses.Length;i++){
  var price=(i+1)*100m;var fee=price*.025m;
  var order=new Order{BuyerId=buyer.Id,SellerId=seller.Id,ProductPrice=price,ShippingFee=10,EscrowFee=fee,TotalAmount=price+10+fee,Status=statuses[i],ReceiverName="Test",ReceiverPhone="0901234567",ShippingAddress="Địa chỉ thử",CompletedAt=statuses[i]==OrderStatus.CompletedReleased?DateTime.UtcNow:null};
  if(i is 1 or 2 or 4)order.EscrowTransactions.Add(new EscrowTransaction{Amount=order.TotalAmount,Status=EscrowStatus.Holding});
  if(i is 3 or 7)order.EscrowTransactions.Add(new EscrowTransaction{Amount=order.TotalAmount,Status=EscrowStatus.Released});
  if(i is 4 or 5 or 7)order.Dispute=new Dispute{RaisedByUserId=buyer.Id,Reason="Khiếu nại giả lập",Status=i==4?"PENDING_REVIEW":i==5?"REFUNDED_BUYER":"RELEASED_SELLER"};
  orders.Add(order);db.Orders.Add(order);
 }
 foreach(var (status,amount) in new[]{(WithdrawalStatus.Pending,50000m),(WithdrawalStatus.Approved,70000m),(WithdrawalStatus.Rejected,90000m)})db.WithdrawalRequests.Add(new WithdrawalRequest{UserId=seller.Id,Amount=amount,Status=status,BankName="Ngân hàng thử",AccountHolder="TEST",AccountNumber="001234"});
 await db.SaveChangesAsync();
 var result=await Api("GET","Admin/analytics",admin);
 decimal Delta(string key)=>result[key]!.GetValue<decimal>()-baseline[key]!.GetValue<decimal>();
 Check(Delta("totalGmv")==2200&&Delta("totalPaidAmount")==2305,"GMV excludes unpaid/refunded/cancelled and separates product value from shipping/fees");
 Check(Delta("platformEscrowRevenue")==30&&Delta("escrowHoldingBalance")==1055,"actual completed fees and HOLDING escrow amounts come from DB");
 Check(Delta("totalOrders")==8&&Delta("completedOrders")==2,"order counters include correct current statuses");
 Check(Delta("disputedOrders")==3&&Delta("pendingDisputes")==1,"historical disputed orders differ from pending dispute queue");
 Check(Delta("pendingWithdrawalCount")==1&&Delta("pendingWithdrawalAmount")==50000,"pending withdrawals exclude approved/rejected requests");
 Check(Delta("totalVerifiedSellers")==1&&Delta("totalActiveStores")==1&&Delta("totalCustomers")==0,"only approved current Shopper and publicly eligible active stores counted; role population unchanged by profile creation");
 Check(result["orderStatusCounts"]!.AsArray().Sum(r=>r!["count"]!.GetValue<int>())==result["totalOrders"]!.GetValue<int>(),"status distribution sums to total orders");
 foreach(var group in statuses.GroupBy(s=>s)){
  int Count(JsonNode data)=>data["orderStatusCounts"]!.AsArray().Where(r=>r!["status"]!.GetValue<string>()==group.Key).Sum(r=>r!["count"]!.GetValue<int>());
  Check(Count(result)-Count(baseline)==group.Count(),"status delta: "+group.Key);
 }
 Check(DateTime.TryParse(result["generatedAt"]!.GetValue<string>(),out _),"server includes query completion timestamp");
 if(args.Contains("--ui")){await File.WriteAllTextAsync(".codex-tmp/analytics-ui.json",JsonSerializer.Serialize(new{adminEmail=admin.Email,password="AnalyticsTest123!"}));Console.WriteLine("UI fixture ready. Press Enter to clean up.");await Task.Run(()=>Console.ReadLine());return;}
 Console.WriteLine($"Analytics HTTP checks passed: {checks}");
}finally{
 var ids=orders.Select(o=>o.Id).ToArray();var userIds=users.Select(u=>u.Id).ToArray();
 await db.WithdrawalRequests.Where(w=>userIds.Contains(w.UserId)).ExecuteDeleteAsync();await db.Disputes.Where(d=>ids.Contains(d.OrderId)).ExecuteDeleteAsync();await db.EscrowTransactions.Where(e=>ids.Contains(e.OrderId)).ExecuteDeleteAsync();await db.Orders.Where(o=>ids.Contains(o.Id)).ExecuteDeleteAsync();await db.Stores.Where(s=>userIds.Contains(s.OwnerId)).ExecuteDeleteAsync();await db.MerchantProfiles.Where(p=>userIds.Contains(p.UserId)).ExecuteDeleteAsync();await db.Users.Where(u=>userIds.Contains(u.Id)&&u.Email.EndsWith(stamp+"@example.com")).ExecuteDeleteAsync();Console.WriteLine("Temporary analytics fixtures cleaned; no external transfer, upload or notification.");
}
