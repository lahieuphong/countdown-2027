# Tư liệu của phim

Bản lịch chiếu lại chính các cảnh phim dưới đây, không có tư liệu riêng. Cảnh nào cũng dựng từ ảnh chụp thật trên Wikimedia Commons, tách lớp bằng mặt nạ vẽ tay. Không cảnh nào dùng video, và không dùng AI ở bất kỳ bước xử lý ảnh nào. Tác giả, giấy phép và phần chỉnh sửa của từng ảnh nằm trong [CREDITS.md](../CREDITS.md).

## Từng cảnh

- **Ảnh gốc** là mã trong [assets/catalog.json](../assets/catalog.json), kèm bề ngang bản gốc trên Commons (điểm ảnh).
- **Tệp** nằm trong [public/media/](../public/media/); `an-giang-{2560,1440}` là hai cỡ WebP cho màn hình lớn và nhỏ. Mỗi ảnh nền còn có một bản dự phòng `.jpg` cùng tên.
- **Mã cảnh** nằm trong [src/scenes/](../src/scenes/).

| Cảnh | Tư liệu | Ảnh gốc | Tệp | Mã cảnh |
| --- | --- | --- | --- | --- |
| Mặt trống thức giấc | Ảnh nền, trống và chim Lạc dựng từ hoa văn có nguồn, cánh đào | `bien-may` 7630, `trong-hoa-van` SVG, `trong-hien-vat` 4000, `canh-dao-1` 4032 | `bien-may-{3072,1920}`, `trong-hoa-van-{2048,1024}`, `trong-gi`, `chim-lac`, `canh-dao` | `opening.ts` |
| 10 • Mù Cang Chải | Ảnh 2 lớp | `mu-cang-chai` 2048, `canh-dao-1` 4032 | `mu-cang-chai-{2048,1280}`, `mu-cang-chai-mask`, `canh-dao` | `terraces.ts` |
| 9 • Hà Nội | Ảnh 3 lớp, mặt nước, chim Lạc | `ho-guom` 2617, `trong-hoa-van` | `ho-guom-{2560,1440}`, `ho-guom-mask`, `chim-lac` | `turtleTower.ts` |
| 8 • Hạ Long | Hai ảnh: ngang tầm thuyền, rồi nhìn từ cao 2 lớp có mặt nước | `ha-long-tim` 2999, `ha-long-cao` 3888 | `ha-long-tim-{2560,1440}`, `ha-long-tim-mask`, `ha-long-cao-{2560,1440}`, `ha-long-cao-mask` | `bay.ts` |
| 7 • Huế | Ảnh 2 lớp, mặt nước, hoa đăng cắt từ ảnh thật | `song-huong` 4000, `hoa-dang-2` 6000 | `song-huong-{2560,1440}`, `song-huong-mask`, `cat-hoa-dang` | `river.ts` |
| 6 • Đà Nẵng | Hai ảnh: toàn cảnh cầu có mặt nước, rồi cận đầu rồng | `da-nang-chieu` 7552, `dau-rong` 3072 | `da-nang-chieu-{2560,1440}`, `da-nang-chieu-mask`, `dau-rong-{3072,1800}` | `dragon.ts` |
| 5 • Hội An | Hai ảnh: đèn lồng 2 lớp, rồi phố bên sông có mặt nước | `den-long` 4953, `hoi-an` 6423 | `den-long-{2560,1440}`, `den-long-mask`, `hoi-an-{2560,1440}`, `hoi-an-mask` | `oldTown.ts` |
| 4 • An Giang | Ảnh 2 lớp, mặt nước | `an-giang` 6296 | `an-giang-{2560,1440}`, `an-giang-mask` | `palms.ts` |
| 3 • Cần Thơ | Ảnh 3 lớp, mặt nước | `cho-noi` 4032 | `cho-noi-{2560,1440}`, `cho-noi-mask` | `market.ts` |
| 2 • Mũi Cà Mau | Ảnh nền có mặt nước, ghép biểu tượng con thuyền và mặt trăng | `ca-mau-bien` 2560, `ca-mau` 2216, `trang` 6000 | `ca-mau-bien-{2560,1440}`, `ca-mau-bien-mask`, `cat-tuong-dai-ca-mau`, `cat-trang` | `cape.ts` |
| 1 • TP. Hồ Chí Minh | Ảnh 2 lớp, mặt nước | `tp-hcm` 5239 | `tp-hcm-{2560,1440}`, `tp-hcm-mask` | `tower.ts` |
| 0 • Vòng trống | Ảnh nền, trống | `bien-may`, `trong-hoa-van`, `trong-hien-vat` | `bien-may-{3072,1920}`, `trong-hoa-van-{2048,1024}`, `trong-gi` | `zero.ts` |
| Hoa pháo đầu năm | Ảnh 3 lớp, mặt nước, trống và chim Lạc | `tp-hcm-song` 7074, `trong-hoa-van`, `trong-hien-vat` | `tp-hcm-song-{2560,1440}`, `tp-hcm-song-mask`, `trong-hoa-van-1024`, `trong-gi`, `chim-lac` | `burst.ts`, `shows/city.ts` |
| Pháo TP. Hồ Chí Minh | chung với Hoa pháo đầu năm | chung | chung | `shows/city.ts` |
| Pháo Cần Thơ | Ảnh 2 lớp, mặt nước | `cau-can-tho` 4032 | `cau-can-tho-{2560,1440}`, `cau-can-tho-mask` | `shows/river.ts` |
| Pháo Đồng Tháp | Ảnh 2 lớp | `dong-thap` 3296 | `dong-thap-{2560,1440}`, `dong-thap-mask` | `shows/pond.ts` |
| Pháo Đà Lạt | Ảnh 2 lớp, mặt nước | `da-lat-dem` 3072 | `da-lat-dem-{2560,1440}`, `da-lat-dem-mask` | `shows/valley.ts` |
| Pháo Đà Nẵng | Ảnh 3 lớp, mặt nước | `rong-cau` 5365 | `rong-cau-{2560,1440}`, `rong-cau-mask` | `shows/dragonBridge.ts` |
| Pháo Hà Nội | Ảnh 3 lớp, mặt nước | `ho-guom-dem` 6777 | `ho-guom-dem-{2560,1440}`, `ho-guom-dem-mask` | `shows/lake.ts` |
| Dải sáng Việt Nam | **Bản thay thế:** trống đồng thay cho bản đồ | như 0 • Vòng trống | như 0 • Vòng trống | `closing.ts` |
| Chúc Mừng Năm Mới 2027 | Ảnh nền, trống, chim Lạc, cánh đào, cành mai và cành đào cắt từ ảnh thật | như Mặt trống thức giấc, thêm `mai-2` 3454, `hoa-dao-canh` 4032 | như Mặt trống thức giấc, thêm `cat-canh-mai`, `cat-canh-dao-cay` | `closing.ts` |

Ghi chú về nội dung ảnh:

- Hai ảnh ở cảnh Mũi Cà Mau chụp cùng một nơi. Biểu tượng con thuyền được cắt từ ảnh `ca-mau` rồi đặt lên ảnh `ca-mau-bien`, nên vị trí của nó trên bờ không phải vị trí thật.
- Hoa đào chụp ở Virginia, Hoa Kỳ. Phim chỉ dùng cánh hoa và cành hoa, không dùng cảnh vật.
- Cánh buồm ở cảnh Hạ Long có chữ “Asia Cruise” vì con thuyền thật mang chữ đó.

## Còn thiếu

| Việc | Hiện trạng | Để hoàn tất |
| --- | --- | --- |
| Bản đồ Việt Nam ở giây 117,5–124,5 | Dùng trống đồng. Bản đồ trong bộ mẫu đặt Trường Sa lệch hẳn về phía tây so với kinh độ thật nên không dùng. | Cần tệp bản đồ được cơ quan có thẩm quyền công bố hoặc duyệt, đủ Hoàng Sa và Trường Sa. |
| Video Cầu Rồng phun lửa thật | Lửa được vẽ bằng mã. Video trên Commons chưa tải được vì máy chủ giới hạn lượt tải (lỗi 429). | Bộ vẽ hiện chỉ nhận ảnh tĩnh, nên cần cả tệp video lẫn phần phát video trong [dragon.ts](../src/scenes/dragon.ts). |
| Âm thanh | Phim im lặng, giao diện không có nút loa. | Cần tệp nhạc có giấy phép. |

## Khi ảnh không tải được

Bộ vẽ thử lần lượt: WebP vừa màn hình, WebP cỡ còn lại, JPEG rộng 960 điểm. Hỏng cả ba thì cảnh dùng ảnh 24 điểm nằm sẵn trong mã, nên khung hình không bao giờ đen. Sau 15 giây, tệp hỏng được thử lại.

Máy không có WebGL2 hoặc không có card đồ họa dùng bản Canvas 2D với chính các ảnh JPEG này và mặt trống dựng từ `trong-hoa-van-1024`.

Hai cảnh giao thừa (Vòng trống, Hoa pháo đầu năm) và lời chúc cuối được nạp từ màn mở và giữ suốt phim, nên mất mạng giữa buổi thì các khoảnh khắc này vẫn đủ hình.

Lúc màn mở còn chờ ảnh, trang hiện mặt trống mờ nằm sẵn trong CSS ([src/cover/](../src/cover/), dưới 1 KB mỗi ảnh). Hai ảnh này là khung hình giây 3,1 của phim, bản ngang và bản dọc, thu còn 64 và 32 điểm ngang; đổi cảnh mở màn thì cần chụp và thu lại.

## Thay ảnh của một cảnh

1. Thêm ảnh vào `assets/catalog.json`: `id`, `title` (đúng tên tệp trên Commons, có tiền tố `File:`), `name` (tên tiếng Việt để ghi nguồn), `license`, `scenes`, `changes`. Nếu `name` khác ảnh cũ, sửa luôn tên đó ở mục `photos` trong [src/calendar/content.ts](../src/calendar/content.ts), vì tờ lịch tìm tác giả theo tên này.
2. Chạy `pnpm assets:fetch <id>`. Lệnh tải bản gốc vào `.cache/originals/` và khóa tác giả, giấy phép, mã băm vào `assets/sources.lock.json`. Nếu giấy phép trên Commons khác với `catalog.json`, lệnh không tải ảnh đó và báo để bạn kiểm tra.
3. Sửa mục của cảnh trong [assets/plates.json](../assets/plates.json) theo bảng bên dưới.
4. Vẽ lại mặt nạ `assets/masks/<id của mục>.svg`: khung 1000×1000 phủ kín ảnh, đỏ là lớp cắt thứ nhất, lục là lớp thứ hai, lam là mặt nước.
5. Chạy `pnpm assets:build <id của mục> credits`.
6. Chạy `pnpm dev`, tua tới cảnh đó. Chỉnh đường máy ở đầu tệp cảnh nếu bố cục ảnh mới khác ảnh cũ.
7. Chạy `pnpm test`: bộ kiểm thử báo nếu máy quay lộ mép ảnh ở bất kỳ tỉ lệ màn hình nào, hoặc thiếu nguồn, thiếu tệp.

Thông số của một ảnh nền:

| Thông số | Ý nghĩa |
| --- | --- |
| `source` | Mã ảnh gốc |
| `crop` | Khung cắt [trái, trên, phải, dưới] theo tỉ lệ ảnh gốc |
| `widths` | Bề ngang các bản WebP |
| `fov` | Góc nhìn dọc của ống kính, tính bằng độ |
| `horizon` | Vị trí đường chân trời, 0 là mép trên và 1 là mép dưới; có thể nằm ngoài ảnh |
| `eye` | Độ cao máy ảnh so với mặt nước hoặc mặt đất |
| `shore` hoặc `wall` | Vị trí bờ xa trong ảnh, hoặc cự ly thẳng tới lớp nền sau |
| `skyTop`, `skyExtend` | Phần chỉ có trời và mức được kéo cao thêm cho màn hình dọc |
| `cards` | Các lớp cắt: `contact` là vị trí chân vật trong ảnh, hoặc `distance` là cự ly |
| `clone`, `wide` | Cách lấp phần nền bị lớp cắt che |
| `mirror` | Mặt nước chủ yếu soi bóng bờ xa |
| `keys`, `feather` | Bám mép vật theo màu, và độ mềm mép, theo thứ tự đỏ, lục, lam |
| `pad` | Nối thêm viền trơn quanh ảnh có nền tối |
| `focus` | Điểm giữ lại khi bản Canvas 2D phải cắt ảnh |
| `denoise`, `quality` | Lọc nhiễu trời đêm và mức nén WebP |

Hoa đăng, cành mai, cành đào, mặt trăng và biểu tượng Cà Mau cắt theo [assets/cutouts.json](../assets/cutouts.json). Đường bao cánh hoa nằm trong [tools/build/petals.mjs](../tools/build/petals.mjs). Dựng lại cả hai bằng `pnpm assets:build cutouts petals`.

## Dùng ảnh ngoài Commons

Đặt ảnh vào `.cache/originals/<id>.jpg`. Tự viết mục trong `assets/catalog.json` và `assets/sources.lock.json` với `title`, `author`, `license`, `licenseUrl`, `page`, `width`, `height`. Từ đó làm tiếp từ bước 3 ở trên. Chỉ dùng ảnh bạn có quyền phát hành.

## Dựng lại toàn bộ

```sh
pnpm assets:fetch   # khoảng 90 MB, tải chậm để tôn trọng giới hạn của Commons
pnpm assets:build
```

Tệp đã dựng nằm sẵn trong Git, nên chỉ cần hai lệnh này khi đổi ảnh.
