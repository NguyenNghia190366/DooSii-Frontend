# Nghiệm thu mô phỏng mua hàng — 07/11/2026

Kết quả: đạt trong phạm vi kiểm thử tự động API/JWT/SQL, gateway giả và render SSR. Không phải chứng nhận đã thử người dùng bấm toàn luồng trên trình duyệt, hãng thật hoặc chuyển khoản thật.

## Ma trận 5 nhóm nghiệp vụ

| Nhóm | Tình huống và kết quả đã xác minh |
|---|---|
| Đơn thành công | Giá do BE tính, chọn hãng/phí theo tỉnh, chốt snapshot; SDK trả QR qua HTTP giả; webhook ký hợp lệ ghi đúng một escrow; shop gửi đúng hãng; buyer nhận kiện giữ tiền, chấp nhận hàng mới RELEASED/SOLD; 72 giờ tính từ nhận kiện; chi trả không trừ ví hai lần. |
| Hủy đơn | Chưa trả tiền: CANCELLED, không có escrow/lệnh hoàn, sản phẩm AVAILABLE và bỏ lượt giữ. Đã trả tiền/chưa gửi: DISPUTED chặn gửi hàng, không được release seller, admin duyệt REFUNDED rồi buyer gửi tài khoản và duyệt lệnh chi riêng; PROCESSING chưa được coi là đã hoàn tiền. |
| Giao lỗi | PAYOS: không suy đoán đã nhận từ ngày gửi; khiếu nại có bằng chứng đóng băng đơn, chặn chấp nhận/release, admin có thể duyệt hoàn; webhook cũ gửi lại không mở lại đơn. COD: ghi nhận thất bại → giao lại hoặc hoàn về, giữ món khi đang vận chuyển và chỉ nhả khi nhận lại; thu COD đồng thời với giao lỗi chỉ có một nhánh thắng. Fake adapter hành trình sai mã/timeout/hàng hoàn không được tự giải phóng ký quỹ. |
| Khiếu nại/trả hàng | Chặn sai người, thiếu bằng chứng/phiên bản cũ, thời hạn không hợp lệ. Escrow lệch tổng chặn phán quyết. COD có bước nhận lại, kiểm tra và chứng từ hoàn riêng; hoàn/giữ hàng và mở bán lại kiểm tra đúng chủ lượt giữ. |
| Lỗi thanh toán/chi tiền | Chữ ký sai bị từ chối; tiền về muộn/sai số tiền chuyển đối soát, không tự ghi ký quỹ. Webhook trùng không nhân tiền. Chi tiền timeout tra cùng reference, không gửi lại bằng mã mới; sai amount/destination cần đối soát; FAILED tiếp tục giữ khoản tiền; TEST luôn gắn nhãn mô phỏng. |

## Số kiểm tra đạt

| Bộ BE | Số kiểm tra |
|---|---:|
| OnlinePaymentChecks | 89 |
| BankTransferChecks | 50 |
| ShippingFeeChecks | 35 |
| ShipmentChecks | 17 |
| DeliveryChecks | 20 |
| ReturnChecks | 35 |
| **Tổng BE** | **246** |

- Trong các bộ trên có 52 ca HTTP/JWT/controller và 4 ca SDK chi trả HTTP giả, đã nằm trong tổng BE, không cộng hai lần.
- FE: 159 tests đạt; lint sạch, build đạt. Build còn cảnh báo bundle lớn hiện có.
- Render SSR: tiến trình đơn, hãng/phí checkout, form vận đơn khóa hãng, duyệt hoàn/chi trả, TEST/pending/succeeded, quyền admin và buyer đạt.
- Tất cả project BE build 0 warnings/errors. DB thật SQL Server nhưng dữ liệu trong DB thử GUID tách riêng; gateway thanh toán/chi/hành trình đều giả. Không dùng khóa ứng dụng để tạo giao dịch thật.

## Điều chỉnh trong đợt nghiệm thu

- Thêm 8 assertions OnlinePaymentChecks cho hủy chưa trả tiền và PAYOS giao lỗi → khiếu nại có bằng chứng → quyết định hoàn → replay webhook không mở lại đơn.
- Bộ ReturnChecks lần đầu lỗi vì dùng model hiện tại để ghi Order vào schema lịch sử trước migration. Sửa fixture bằng INSERT theo đúng cột lịch sử, giữ nguyên việc kiểm nâng cấp bảo toàn đơn/snapshot; chạy lại đạt 35 ca. Không nới business rule hoặc bỏ kiểm tra migration để vượt lỗi.
- Không cần sửa code ứng dụng hoặc deploy lại cho các thay đổi chỉ ở test này.

## An toàn dữ liệu và dấu vết

- DoosiiDb sau chạy vẫn 5 đơn, 0 BankTransfers. Không thêm đơn thành công hoặc hành trình giả vào DB ứng dụng.
- Các DB DoosiiOnlineTest_GUID, DoosiiBankTransferTest_GUID, DoosiiShippingFeeTest_GUID, DoosiiShipmentTest_GUID, DoosiiDeliveryTest_GUID và DoosiiReturnsTest_GUID được tạo/xóa bởi từng bộ; đã kiểm tra không còn DB của các nhóm này.
- Build, log mỗi suite và kết quả exitCode nằm trong BE/.build-part7/acceptance-20261107; results.json cuối có cả 6 exitCode=0. Log ReturnChecks-rerun.log là kết quả sau sửa fixture; log lỗi lần đầu giữ để truy vết.
- Kênh chi local tiếp tục tắt. Chưa kiểm chứng webhook công khai/tài khoản ngân hàng, phí thực tế hãng, thao tác trình duyệt hay điều kiện deploy.

## Bước nghiệm thu còn lại trước vận hành thật

Thử thao tác giao diện bằng tài khoản buyer/shop/admin, kiểm PayOS thật với số tiền đã được chủ tài khoản chấp thuận và đối chiếu ngân hàng, sau đó kiểm riêng kênh chi thật cùng cấu hình domain/HTTPS/webhook ổn định. FAILED, tiền chuyển thừa/về muộn và đảo chiều sau thành công vẫn có quy trình hỗ trợ như tài liệu B3/B4.
