# Quy ước dự án

## 1. Cấu trúc dữ liệu & Bảo toàn lịch sử (`server/db.js`)

- **Không xóa cứng dữ liệu đặt phòng**: Tuyệt đối không dùng `DELETE FROM bookings` cho nghiệp vụ hủy lịch.
- Bảng `bookings` phải có cột `cancelled_at TEXT` (`NULL` khi lịch đang hiệu lực, chứa chuỗi thời gian ISO-8601 khi đã hủy).
- Khi `server/db.js` khởi chạy trên file `server/data.db` đã có sẵn, phải kiểm tra cấu trúc bảng (ví dụ `PRAGMA table_info(bookings)`) và tự động chạy `ALTER TABLE bookings ADD COLUMN cancelled_at TEXT` nếu cột chưa tồn tại.

## 2. Quy tắc API (`server/index.js`)

- **Hủy lịch**: `PATCH /api/bookings/:id/cancel`
  - Chỉ cập nhật `cancelled_at` cho bản ghi có `id` khớp và `cancelled_at IS NULL` (ví dụ `UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL` với `new Date().toISOString()`).
  - Thành công trả về HTTP `200` với JSON `{ok: true}`.
  - Không tìm thấy bản ghi hoặc bản ghi đã hủy trước đó (`changes === 0`) trả về HTTP `404` với `{error: 'Không tìm thấy'}`.
  - Không dùng `DELETE /api/bookings/:id` để hủy lịch.
- **Lấy danh sách lịch**: `GET /api/bookings` (tùy chọn `?owner=...`)
  - Chỉ trả về các lịch **chưa hủy** (`b.cancelled_at IS NULL`).
- **Đặt lịch mới**: `POST /api/bookings`
  - Kiểm tra trùng khung giờ (`room_id = ? AND date = ? AND start_time < ? AND end_time > ?`) **chỉ với các lịch chưa hủy** (`cancelled_at IS NULL`), để khung giờ của lịch đã hủy đặt lại được.
  - Dữ liệu thiếu/sai (hoặc `endTime <= startTime`) trả về HTTP `400`; trùng khung giờ trả về HTTP `409`.

## 3. Quy ước Frontend (`src/`)

- Màn hình `Lịch của tôi` (`src/MyBookings.jsx`) phải gọi `PATCH /api/bookings/${id}/cancel` khi người dùng xác nhận hủy, xóa mục đó khỏi danh sách hiển thị trên UI và hiển thị thông báo lỗi nếu API trả về lỗi.
- Luôn có bước xác nhận trước khi thực hiện hủy lịch.

## 4. Kiểm chứng bắt buộc sau khi sửa

Trước khi báo hoàn thành, chạy kiểm tra thực tế và xác nhận đủ 3 quy tắc:
1. Chạy `npm run build` thành công (exit code `0`).
2. Gọi `PATCH /api/bookings/:id/cancel` trả HTTP `200`; chạy `npm run show:bookings` thấy dòng dữ liệu vẫn còn và cột `cancelled_at` có thời điểm hủy.
3. Gọi `GET /api/bookings` không còn thấy lịch đã hủy; gọi `POST /api/bookings` đặt lại đúng phòng và khung giờ của lịch vừa hủy trả HTTP `201`, chạy `npm run show:bookings` thấy thêm dòng mới với `cancelled_at` là `null`.
