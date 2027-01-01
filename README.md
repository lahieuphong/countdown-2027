# Việt Nam • Chúc Mừng Năm Mới 2027

Đón năm mới theo hai phong cách, chạy ngay trong trình duyệt:

- **Bản phim:** <https://countdown-2027-vn.vercel.app>. Thước phim đếm ngược toàn màn hình, dài 134 giây. Phim mở bằng mặt trống đồng, đi qua mười miền đất với các số từ 10 tới 1, bừng sáng ở giây 84 rồi khép lại bằng pháo hoa và lời chúc.
- **Bản lịch:** <https://countdown-2027-vn.vercel.app/lich>. Trang web cuộn, dựng như cuốn lịch bloc treo tường: cuộn tới đâu xé tới đó. Mười tờ cuối năm là mười miền đất, hết tờ cuối thì tới pháo hoa giao thừa và tờ lịch đầu năm.

Cảnh nền là ảnh chụp thật có nguồn và giấy phép rõ ràng, tách lớp để máy quay di chuyển có chiều sâu. Chữ số, pháo hoa, lửa, đèn trời và ánh sáng được vẽ bằng Three.js trên WebGL2. Hình động trên tờ lịch là chính các cảnh phim đó, được vẽ tại chỗ chứ không phải video. Cả hai bản đều không có âm thanh.

## Chạy trên máy

Cần Node 22.18 trở lên. Dự án dùng pnpm; nếu máy chưa có, thêm `corepack` trước mỗi lệnh, ví dụ `corepack pnpm install`.

```sh
pnpm install
pnpm dev        # bản phim: http://localhost:5173, bản lịch: http://localhost:5173/lich.html
```

Xem đúng bản sẽ phát hành:

```sh
pnpm build      # xuất ra thư mục dist/
pnpm preview    # http://localhost:4173
```

`dist/` là trang tĩnh, đặt ở thư mục con cũng chạy được. Bản build không tải gì từ mạng ngoài.

## Cách xem

| Địa chỉ | Cách chạy |
| --- | --- |
| `/` | **Xem phim ngay.** Bấm nút để xem từ đầu; tạm dừng, tua và xem lại được. |
| `/?mode=live` | **Trình chiếu đúng giao thừa.** Phim tự bắt đầu lúc 23:58:36 ngày 31/12 (giờ Việt Nam) để giây 84 rơi đúng 0 giờ. Ai vào muộn sẽ vào đúng cảnh đang chiếu. |
| `/lich` | **Xé lịch.** Cuộn chuột, vuốt lên hoặc bấm số trên thước bên phải. Thêm `#` và tên tờ vào cuối địa chỉ thì mở thẳng tờ đó, ví dụ `/lich#ha-long`. Khi chạy trên máy, địa chỉ là `/lich.html`. |

Chế độ trình chiếu dùng đồng hồ của máy người xem. Máy lệch giờ bao nhiêu thì phim lệch bấy nhiêu, nên hãy bật tự động đồng bộ giờ trên máy trình chiếu.

Phím tắt khi xem phim: `Space` hoặc `K` để dừng/chạy, `←` `→` để tua 5 giây, `Home` để xem lại, `F` để mở toàn màn hình, `Esc` để thoát.

## Xem thử giao thừa ngay bây giờ

Bản phát triển có đồng hồ giả. Chạy `pnpm dev` rồi mở:

- <http://localhost:5173/?mode=live&offset=-90>: như thể còn 90 giây nữa tới giao thừa. Màn chờ hiện 6 giây rồi phim tự chạy.
- <http://localhost:5173/?mode=live&offset=-5>: vào thẳng 5 giây cuối.
- <http://localhost:5173/?mode=live&offset=60>: sau khi phim đã kết thúc.

`offset` là số giây so với giao thừa. Bản build bỏ qua tham số này.

## Đổi năm

Sửa `year` và `targetISO` trong [src/config.ts](src/config.ts), rồi chạy `pnpm build`. Chữ nổi ở thiệp cuối, tiêu đề trang, đồng hồ chờ và mọi ngày trên tờ lịch đều lấy từ tệp này.

Ngày âm lấy từ bộ lịch có sẵn trong Node, vốn tính theo giờ Trung Quốc nên có năm lệch lịch Việt Nam một ngày. Vì vậy hãy chạy `pnpm test` sau khi đổi năm: bài kiểm thử tự tính kỳ trăng mới theo giờ Việt Nam và báo nếu không khớp.

## Thay đúng một cảnh

Mỗi cảnh có ảnh nền riêng trong [assets/plates.json](assets/plates.json), nên thay một cảnh không ảnh hưởng cảnh khác. Ví dụ thay ảnh cảnh số 4:

1. Thêm ảnh mới vào [assets/catalog.json](assets/catalog.json): mã, tên tệp trên Wikimedia Commons, giấy phép và cảnh dùng.
2. Chạy `pnpm assets:fetch <mã>` để tải bản gốc và khóa thông tin tác giả, giấy phép.
3. Trong `assets/plates.json`, tìm mục có `"scenes": ["4"]`, đổi `source` sang mã mới rồi chỉnh khung cắt và đường chân trời.
4. Vẽ lại mặt nạ của ảnh đó trong `assets/masks/`.
5. Chạy `pnpm assets:build an-giang credits` để dựng lại riêng ảnh này và danh sách nguồn (`an-giang` là `id` của mục ở bước 3).
6. Chạy `pnpm dev`, tua tới cảnh vừa thay và chỉnh đường máy trong tệp của cảnh nếu cần.

Bản lịch chiếu chính các cảnh này nên hình trên tờ lịch tự đổi theo. Lời trên từng tờ và tên ảnh ghi ở dòng nguồn nằm trong [src/calendar/content.ts](src/calendar/content.ts).

Ý nghĩa từng thông số, tệp của từng cảnh và cách dùng ảnh ngoài Commons nằm trong [docs/ASSETS.md](docs/ASSETS.md).

## Kiểm tra

```sh
pnpm lint
pnpm typecheck
pnpm test         # dòng thời gian, đồng hồ, nét số, khung máy quay, thiệp cuối, tư liệu, ngày trên tờ lịch
pnpm test:e2e     # dựng bản build rồi chạy trên Chrome và WebKit
pnpm check:dist   # bản build không lẫn bộ mẫu, tư liệu thô hay khóa bí mật
```

`test:e2e` dùng Chrome đã cài trên máy. Lần đầu cần cài thêm WebKit bằng `pnpm exec playwright install webkit`.

Kết quả đã chạy, hiệu năng đo được, ảnh chụp và trạng thái 21 cảnh: [docs/QA.md](docs/QA.md).

## Phát hành lên Vercel

Dự án `countdown-2027` trên Vercel đã nối với kho GitHub này. Mỗi lần push lên `main`, Vercel tự cài, build rồi chuyển địa chỉ chính sang bản mới. Build hỏng thì trang giữ nguyên bản cũ. Các nhánh khác chỉ tạo bản xem thử ở địa chỉ riêng.

Vercel chỉ kiểm tra kiểu dữ liệu và build, không chạy test. Vì vậy hãy chạy các lệnh ở phần [Kiểm tra](#kiểm-tra) trước khi push lên `main`.

Khi cần phát hành thẳng từ máy, không qua GitHub, chạy ở thư mục gốc:

```sh
pnpm dlx vercel login      # chỉ cần lần đầu trên mỗi máy
pnpm dlx vercel deploy --prod --project countdown-2027
```

Lệnh này gửi cả thư mục, kể cả tệp mà Git bỏ qua. Vì vậy [.vercelignore](.vercelignore) chặn tất cả và chỉ mở những gì bản build cần. Bản build từ GitHub cũng theo tệp này, nên khi cần thêm tệp hay thư mục mới ở gốc dự án, hãy mở thêm ở đó.

## Cấu trúc

```text
index.html          trang bản phim
lich.html           trang bản lịch
src/config.ts       năm, lời chúc, thời điểm giao thừa
src/app/            trình phát, giao diện bản phim và phần hai trang dùng chung
src/calendar/       bản lịch: lời trên từng tờ, ngày tháng, chiếu phim vào khung ảnh
src/clock/          đồng hồ xem ngay và đồng hồ trình chiếu
src/timeline/       mốc 21 cảnh, tính cảnh theo giây
src/engine/         bộ vẽ, máy quay, ảnh nền nhiều lớp, hậu kỳ
src/fx/             hạt, cánh hoa, pháo hoa, lửa, chữ nổi
src/scenes/         từng cảnh của phim
src/fallback/       bản Canvas 2D cho máy không có WebGL2 hoặc card đồ họa
assets/             danh mục nguồn, công thức cắt ảnh, mặt nạ
tools/              nhập nguồn, dựng tư liệu, kiểm tra bản build
```

## Nguồn tư liệu

Tác giả, giấy phép và phần đã chỉnh sửa của từng ảnh nằm trong [CREDITS.md](CREDITS.md) và ở nút “Nguồn tư liệu” trên trang. Bản chỉnh sửa từ ảnh CC BY-SA giữ nguyên giấy phép CC BY-SA.

Cảnh “Dải sáng Việt Nam” đang dùng trống đồng thay cho bản đồ, vì chưa có bản đồ được duyệt đủ căn cứ về Hoàng Sa và Trường Sa.
