# Bàn giao: đổi giờ lịch đặt phòng

## Trạng thái thực tế sau khi kiểm tra lại
- Chức năng đổi giờ lịch ở màn "Lịch của tôi" (`src/MyBookings.jsx` gọi `POST /api/bookings/:id/reschedule` ở `server/index.js`) **đã hoạt động và đã được kiểm chứng thực tế** trên trình duyệt + `npm run show:bookings`:
  1. **Lưu CSDL & giữ sau tải lại trang (Đạt):** Đổi `"Họp nhóm tuần"` (`Phòng Sen`, `2026-12-14`) từ `10:00–11:00` sang `11:00–12:00`, tải lại trang vẫn giữ `11:00–12:00`.
  2. **Không sửa dòng cũ (Đạt):** `npm run show:bookings` xác nhận bản ghi cũ (`id=4`) được giữ nguyên giờ và gán `cancelled_at`, đồng thời tạo bản ghi mới (`id=7`, `11:00–12:00`, `cancelled_at = null`).
  3. **Báo lỗi trùng giờ cùng phòng, cùng ngày (Đạt):** Khi đã có `"Kiểm tra trùng giờ"` (`Phòng Sen`, `2026-12-14`, `15:00–16:00`), đổi giờ `"Họp nhóm tuần"` sang `15:30–16:30` trả HTTP `409` và hiển thị `"Phòng đã có người đặt trong giờ này"`, không ghi đè dữ liệu.
- Ô tìm kiếm ở màn `"Lịch của tôi"`: **chưa làm**.
- Lưu ý môi trường dev: khi chạy Vite trên Windows để mở từ trình duyệt IPv4, dùng `--host 127.0.0.1` (`npx vite --host 127.0.0.1 --port 5190 --strictPort`), vì `npm run dev` mặc định có thể chỉ lắng nghe trên `[::1]:5190`.

## Quyết định đã chốt
- Đổi giờ không sửa dòng cũ: đánh dấu hủy lịch cũ (`cancelled_at`) và tạo lịch mới trong transaction SQLite (`BEGIN IMMEDIATE ... COMMIT`).
- Kiểm tra trùng giờ chỉ xét các lịch đang hoạt động (`cancelled_at IS NULL`) cùng `room_id`, cùng `date`, loại trừ chính lịch đang đổi (`id != ?`).

## Việc tiếp theo
- Thêm ô tìm kiếm cho danh sách ở màn "Lịch của tôi" (`src/MyBookings.jsx`) và kiểm chứng lại trên trình duyệt + `npm run build`.
