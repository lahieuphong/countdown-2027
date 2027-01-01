# Kết quả kiểm tra

Kiểm tra ngày 02/01/2027, trên bản build từ đúng mã nguồn này. Bản đó đang phát tại <https://countdown-2027-vn.vercel.app>. Số liệu nào đo từ trước có ghi ngày riêng.

| Mức | Đạt tới đâu |
| --- | --- |
| Đã chạy được | Bản phim đủ 21 cảnh và cả hai cách xem, bản lịch đủ 19 tờ và phần cuối trang, trên Chrome và WebKit. Máy không có card đồ họa dùng bản Canvas 2D. |
| Đã xem và kiểm thử | Từng cảnh phim đã được xem bằng mắt ở tám cỡ màn hình trên Chrome và hai cỡ trên WebKit. Từng tờ lịch đã được xem ở 1440×900 và 390×844 trên Chrome, một số tờ ở các cỡ khác, trên WebKit và Firefox. Tất cả trên một máy tính Windows. |
| Đủ tư liệu để phát hành | Cả bản lịch và 20 cảnh phim. Cảnh “Dải sáng Việt Nam” còn chờ bản đồ được duyệt, hiện dùng trống đồng thay thế; bản lịch không dùng cảnh này. |
| Chưa thử | iPhone, điện thoại Android, máy Mac và máy trình chiếu. Ảnh cỡ điện thoại bên dưới chụp từ trình duyệt máy tính thu khung. WebKit ở đây là bản chạy trên Windows, không phải Safari thật. |

## Lệnh đã chạy

| Lệnh | Kết quả |
| --- | --- |
| `pnpm lint` | Không có lỗi |
| `pnpm typecheck` | Không có lỗi |
| `pnpm test` | 180/180 bài đạt |
| `pnpm build` | Xong: 113 tệp, 15,41 MB |
| `pnpm check:dist` | Sạch: không có video mẫu, khung tham chiếu, tư liệu thô, khóa bí mật hay địa chỉ tải ngoài |
| `pnpm test:e2e` | 108/108 bài đạt: 54 trên Chrome 159, 54 trên WebKit của Playwright 1.65.1 |

Các bài chạy trên trình duyệt gồm:

- **Xem ngay:** dừng, tua, thoát, xem lại ba lượt liền, đổi cỡ màn hình giữa chừng, ẩn rồi mở lại tab, giảm chuyển động. Giao thừa và thiệp cuối không còn shader nào phải vẽ lần đầu.
- **Trình chiếu, với đồng hồ giả:** T−85, T−84, T−1, T, T+1, T+50, vào muộn, khựng hình đúng lúc qua giao thừa, máy đặt ba múi giờ khác nhau, giữ màn hình sáng.
- **Sự cố:** ảnh hỏng, mạng chậm, rớt mạng khi đang tải, mất card đồ họa đúng lúc ảnh đang về, máy không có WebGL2.
- **Bản lịch:** cuộn qua đủ 19 tờ, tờ nào cũng có hình; xé rồi cuộn ngược; thước bên phải, nút Quay lại và phím Tab; chữ nằm gọn ở 17 cỡ cửa sổ, nhỏ nhất 320×256; kéo cửa sổ hay xoay máy vẫn ở đúng tờ; xem xong thì trang nghỉ, không tải thêm gì; mất card đồ họa thì các tờ lấy lại được hình; giảm chuyển động; tắt JavaScript; máy không có WebGL2; không tải được bộ vẽ.

Ngoài các bài tự động, tiến trình đồ họa của Chrome đã được cho sập thật lúc phim đang phát, lúc phim đang dừng và lúc đang xem lịch. Sau khoảng một giây, phim và cả ba tờ lịch gần đó đều có hình lại.

Trừ năm bài cố ý làm hỏng tệp, tắt JavaScript hoặc rời trang giữa chừng, bài nào cũng tính là hỏng nếu trang báo lỗi hoặc thiếu tệp.

Các lệnh trên chạy bằng Node 24.19. Một bản nhân sạch của kho cũng cài và đạt đủ test đơn vị trên Node 22.18, phiên bản thấp nhất được hỗ trợ, rồi build ra 113 tệp giống từng byte với bản trên.

## Bản đang phát

Kiểm tra tại <https://countdown-2027-vn.vercel.app>:

- **Đúng bản đã kiểm thử:** cả 113 tệp trên mạng giống từng byte với bản build ở trên.
- **Bản phim:** trên Chrome cỡ máy tính và WebKit cỡ điện thoại, đủ 21 cảnh có hình. `/?mode=live` đã qua giao thừa nên mở thẳng thiệp cuối, có nút “Xem lại”.
- **Bản lịch:** trên Chrome và WebKit, mỗi trình duyệt cả cỡ máy tính và cỡ điện thoại, đủ 19 tờ có hình. Đi sang bản phim rồi quay lại được. `/lich.html` và `/lich/` tự chuyển về `/lich`.
- **Cả hai bản:** hộp “Nguồn tư liệu” đủ 28 mục, không thiếu tệp, trang không gọi máy chủ nào khác, console không báo lỗi khi đang xem. Riêng lúc chuyển trang mà ảnh còn đang tải, WebKit ghi một dòng lỗi cho mỗi ảnh bị bỏ dở.
- **Không lộ tệp riêng:** mã nguồn, video mẫu, tệp yêu cầu, `.env` và `.git` đều trả về 404.
- **Trình chiếu qua 0 giờ:** đồng hồ của trang được chỉnh như còn 92 giây tới giao thừa, chạy trên Chrome với RTX 3090. Phim tự bắt đầu ở T−84 và dừng ở thiệp cuối tại T+50. Khung hình đầu tiên sau 0 giờ ra ở +5 ms, đúng giây 84 của phim. Khoảng cách lớn nhất giữa hai khung hình là 17,2 ms.

## Phát ba lượt liền

Đo ngày 31/12/2026, trước lần dọn mã và sửa bố cục cuối cùng, trên Chrome với RTX 3090. Phim chạy theo thời gian thật, mỗi lượt đủ 21 cảnh trong 134 giây. Console không có dòng nào, không thiếu tệp, trang không gọi máy chủ ngoài. Bộ nhớ JavaScript sau từng lượt là 12,4, 12,5 và 12,7 MB.

## Hiệu năng đo được

Máy đo: Core i9-12900K, RAM 128 GB, Windows 11, màn hình 60 Hz, Chrome 159.

### Bản phim

Phim chạy theo thời gian thật. Hai dòng đầu đo trên bản đang phát. Ba dòng sau đo ngày 31/12/2026, trước lần dọn mã và sửa bố cục cuối cùng.

| Trường hợp | Đoạn đo | Hình/giây trung bình | Khoảng cách giữa hai hình: 99% dưới / lâu nhất | Card vẽ một hình: trung vị / 95% dưới |
| --- | --- | --- | --- | --- |
| RTX 3090, 1920×1080 | 0–134 s | 60,0 | 16,8 / 66,7 ms | 4,0 / 7,5 ms |
| Intel UHD 770, 1920×1080 | 0–134 s | 57,6 | 33,4 / 50,2 ms | 10,3 / 22,2 ms |
| RTX 3090, giả lập CPU chậm 4 lần, 1366×768 | 60–125 s | 59,4 | 17,0 / 66,7 ms | 3,0 / 11,9 ms |
| Không dùng card đồ họa (bản Canvas 2D), 1366×768 | 60–125 s | 60,0 | 16,8 / 16,8 ms | – |
| Giả lập cỡ điện thoại: 430×932, mật độ điểm 3, Intel UHD 770, CPU chậm 4 lần | 60–125 s | 57,0 | 33,4 / 66,7 ms | 9,8 / 24,4 ms |

- **RTX 3090:** cú 66,7 ms rơi vào lúc vừa bấm nút, khi hình còn đen. Từ đó tới hết phim không khung hình nào lâu quá 17,5 ms.
- **Intel UHD 770:** 8 giây đầu đạt 51 hình/giây. Trong lúc đó phim tự bỏ khử răng cưa rồi hạ bề ngang khung vẽ từ 1920 xuống 1600 điểm, sau đó giữ 56–60 hình/giây tới hết. Pha bừng sáng ở giây 84 đủ 60.
- **Một lần đứng hình trên Intel:** tối 01/01/2027, một lượt phát đứng 8 giây ở giây 82, đúng khung hình đầu tiên của cảnh số 0. Phát lại nhiều lượt không gặp nữa nên chưa chứng minh được nguyên nhân. Nhật ký cho thấy trình điều khiển chỉ dịch xong shader khi cảnh được vẽ lần đầu, vì vậy giao thừa, pháo hoa đầu năm và thiệp cuối nay được vẽ trước ngay từ màn mở. Đo lại thì từ giây 79 tới 84,4 và từ giây 112 tới hết, trình điều khiển không còn phải dịch gì.
- **Hai dòng giả lập:** chạy trên máy tính, không thay được điện thoại thật. Số “lâu nhất” không tính giây đầu, là lúc phim nhảy tới giây 60 để bắt đầu đo.

### Bản lịch

Cuộn bằng con lăn chuột từ tờ 10 tới thiệp cuối, mỗi tờ dừng 1,3 giây. Đo trên chính bản build này.

| Trường hợp | Hình/giây trung bình | Khoảng cách giữa hai hình: 99% dưới / lâu nhất |
| --- | --- | --- |
| RTX 3090, 1920×1080 | 60,0 | 16,8 / 33,3 ms |
| Intel UHD 770, 1920×1080 | 59,0 | 33,5 / 83,3 ms |
| Giả lập cỡ điện thoại: 390×844, mật độ điểm 3, Intel UHD 770, CPU chậm 4 lần | 58,0 | 33,5 / 66,8 ms |

### Dung lượng tải

Đo ở 1920×1080 trên bản đang phát:

| Lúc | Đã tải |
| --- | --- |
| Bản phim: bấm được “Xem ngay”, sau 1,7 giây (RTX 3090) hoặc 2,0 giây (Intel) | 0,3 MB |
| Bản phim: thêm 1,5 giây, đã nạp sẵn cảnh giao thừa và lời chúc | 3,0 MB |
| Bản phim: hết phim | 10,4 MB |
| Bản lịch: bìa có hình, sau 2,5 giây (RTX 3090) | 1,4 MB |
| Bản lịch: cuộn hết trang | 10,4 MB |

Ở cỡ điện thoại 390×844, cuộn hết bản lịch chỉ tải 5,7 MB. Phần mã của cả hai bản nặng 0,84 MB, nén gzip còn 258 KB.

## 21 cảnh

Cảnh nào cũng đã chạy được và đã xem. Cột cuối ghi điểm khác so với khung gần nhất trong bộ mẫu.

| Cảnh | Giây | Hình thật | Tư liệu | Khác bộ mẫu |
| --- | --- | --- | --- | --- |
| Mặt trống thức giấc | 0–8 | Ảnh biển mây, trống dựng từ hoa văn có nguồn | Đủ | Mẫu là địa hình bậc thang mang vân trống, phim là mặt trống trên biển mây |
| 10 • Mù Cang Chải | 8–16 | Ảnh | Đủ | Nhìn từ cao hơn, có dù lượn thay cho cây đào |
| 9 • Hà Nội | 16–24 | Ảnh | Đủ | Ít mặt nước, nhiều sương hơn |
| 8 • Hạ Long | 24–32 | Ảnh | Đủ | Nhìn chéo thay vì thẳng từ trên xuống |
| 7 • Huế | 32–40 | Ảnh | Đủ | Thuyền rồng trên sông Hương thay cho Ngọ Môn |
| 6 • Đà Nẵng | 40–47 | Ảnh, lửa vẽ bằng mã | Đủ | Cận đầu rồng ở bên phải, số ở bên trái |
| 5 • Hội An | 47–55 | Ảnh | Đủ | Nhiều người và thuyền hơn |
| 4 • An Giang | 55–63 | Ảnh | Đủ | Không có nhà sàn |
| 3 • Cần Thơ | 63–70,25 | Ảnh | Đủ | Góc nhìn thấp hơn, ghe đậu hai bên |
| 2 • Mũi Cà Mau | 70,25–79 | Ảnh, ghép thêm biểu tượng con thuyền và mặt trăng | Đủ | Nhìn từ phía rừng đước |
| 1 • TP. Hồ Chí Minh | 79–82 | Ảnh | Đủ | Bố cục như mẫu |
| 0 • Vòng trống | 82–84 | Ảnh biển mây, trống | Đủ | Vành trống lớn hơn, phía sau có biển mây |
| Hoa pháo đầu năm | 84–87 | Ảnh, trống | Đủ | Thêm chùm pháo hình hoa mai năm cánh |
| Pháo TP. Hồ Chí Minh | 87–92 | Ảnh | Đủ | Nhìn từ mặt sông thay vì từ trên cao |
| Pháo Cần Thơ | 92–97 | Ảnh | Đủ | Trời sáng hơn, không có ghe |
| Pháo Đồng Tháp | 97–102 | Ảnh | Đủ | Sen phủ kín mặt nước, không có thuyền |
| Pháo Đà Lạt | 102–107 | Ảnh | Đủ | Nhìn ngang bờ hồ thay cho toàn cảnh thành phố |
| Pháo Đà Nẵng | 107–112 | Ảnh, lửa vẽ bằng mã | Đủ | Cận nhịp cầu, lửa phun từ mép trái |
| Pháo Hà Nội | 112–117,5 | Ảnh | Đủ | Tháp Rùa lớn và gần hơn |
| Dải sáng Việt Nam | 117,5–124,5 | Không có, trống đồng thay cho bản đồ | **Còn thiếu bản đồ được duyệt** | Khác hẳn mẫu |
| Chúc Mừng Năm Mới 2027 | 124,5–134 | Ảnh biển mây, hoa mai, hoa đào, trống | Đủ | Không có bản đồ trước mặt trống |

Nguồn và giấy phép từng ảnh: [CREDITS.md](../CREDITS.md). Việc còn thiếu và cách hoàn tất: [ASSETS.md](ASSETS.md#còn-thiếu).

## Ảnh chụp

Tất cả chụp từ bản build. Bản phim mỗi cảnh một khung, bản lịch mỗi tờ một khung:

- Bản lịch trên Chrome: [1440×900](qa/lich-1440x900.webp), [390×844](qa/lich-390x844.webp) và [sáu thời điểm khi xé một tờ](qa/lich-xe-to.webp).
- Bản phim trên Chrome: [1920×1080](qa/chrome-1920x1080.webp), [2560×1080](qa/chrome-2560x1080.webp), [1024×768](qa/chrome-1024x768.webp), [932×430](qa/chrome-932x430.webp), [430×932](qa/chrome-430x932.webp), [430×739](qa/chrome-430x739.webp) (điện thoại khi thanh công cụ còn hiện), [820×1180](qa/chrome-820x1180.webp) (máy tính bảng cầm dọc). Cỡ 1366×768 cùng tỉ lệ với 1920×1080, đã xem nhưng không lưu riêng.
- Bản phim trên WebKit: [1280×720](qa/webkit-1280x720.webp), [430×932](qa/webkit-430x932.webp).
- [Chuyển động](qa/chuyen-dong.webp) từ 6 sang 5, 3 sang 2, 1 sang 0 và thiệp cuối.
- [Giao diện](qa/giao-dien.webp): màn mở, màn chờ và lúc đã hết phim.

## Giới hạn đã biết

- Mọi cảnh dựng từ ảnh tĩnh tách lớp, không phải cảnh quay. Người, thuyền và xe trong ảnh không tự di chuyển.
- Khung vẽ tối đa là 2560×1440 điểm. Màn hình 4K hiện hình phóng lên từ mức này.
- Trình duyệt chưa có hoạt ảnh theo thanh cuộn thì tờ lịch chỉ trượt lên, không cong và xoay như bị xé. Mọi thứ khác vẫn đủ.
- Firefox 159 mới thử với bản lịch, trên bản build ngay trước bản này. Hình và thao tác đều đúng, nhưng Firefox ghi thêm vài lời nhắc về đồ họa vào console nên không tính vào số bài đạt ở trên. Bản phim chưa thử trên Firefox.
- WebKit trên Windows lâu lâu bỏ mất một lệnh cuộn, kể cả khi trang không chạy JavaScript. Bài kiểm thử vì vậy cuộn lại tới khi được. Chưa gặp trên Chrome.
- Trên máy đo, kết nối `localhost` có lúc đứng 10 hoặc 20 giây ở mọi trình duyệt, chưa rõ nguyên nhân. Bài kiểm thử vì vậy đọc thẳng `dist/` từ đĩa. Phần đồ họa cũng có lúc đứng như vậy: một lần WebKit chờ 15 giây mới được card trả lời, khi nhiều trình duyệt cùng khởi động. Khi trình chiếu, hãy mở trang trước vài phút.
