# Tiến độ

| Mốc | Việc | Trạng thái | Tệp chính | Lệnh |
| --- | --- | --- | --- | --- |
| CD-00 | Dựng dự án, mốc 21 cảnh | Xong | `src/data/timeline.json`, `src/timeline/`, `src/config.ts` | `pnpm timeline:import` |
| CD-01 | Tìm, khóa nguồn và dựng tư liệu | Xong, còn chờ bản đồ được duyệt | `assets/`, `tools/`, `public/media/`, [CREDITS.md](../CREDITS.md), [ASSETS.md](ASSETS.md) | `pnpm assets:fetch`, `pnpm assets:build` |
| CD-02 | Dựng hình theo giây, đồng hồ xem ngay và trình chiếu | Xong | `src/engine/`, `src/clock/`, `src/app/player.ts` | `pnpm dev` |
| CD-03 | Chữ số từ 10 tới 0 | Xong | `src/fx/`, `src/scenes/digitRig.ts` | |
| CD-04 | Đủ 21 cảnh | Xong, cảnh bản đồ dùng trống đồng thay thế | `src/scenes/` | |
| CD-05 | Ánh sáng, pháo hoa, giao diện, màn hình dọc và siêu rộng | Xong | `src/fx/fireworks.ts`, `src/app/ui.ts`, `src/style.css` | |
| CD-06 | Hiệu năng và kiểm thử | Xong, chưa thử trên điện thoại thật | `tests/`, [QA.md](QA.md) | `pnpm test`, `pnpm test:e2e` |
| CD-07 | Rà soát, tài liệu, bàn giao, phát hành | Xong | [README.md](../README.md), [QA.md](QA.md), `vercel.json`, `.vercelignore` | `pnpm build`, `pnpm check:dist` |
| CD-08 | Bản lịch: phong cách thứ hai, dạng trang web cuộn | Xong, chưa thử trên điện thoại và Safari thật | `lich.html`, `src/calendar/`, `tests/e2e/calendar.spec.ts` | `pnpm dev`, rồi mở `/lich.html` |

## Việc còn lại

1. Bản đồ Việt Nam được duyệt, đủ Hoàng Sa và Trường Sa, để thay trống đồng ở giây 117,5–124,5.
2. Video Cầu Rồng phun lửa thật, nếu muốn thay ngọn lửa vẽ bằng mã.
3. Xem thử cả hai bản trên iPhone, máy Android và máy Mac thật, riêng bản phim thêm máy trình chiếu.
4. Nhạc có giấy phép, nếu muốn phim có tiếng.

Hiện trạng và cách hoàn tất từng tư liệu còn thiếu: [ASSETS.md](ASSETS.md#còn-thiếu).
