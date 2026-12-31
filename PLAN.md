# Blox Fruit Stock Tracker — Real-Time Mobile App & Push Notifications

> **Mục tiêu:** Xây dựng ứng dụng mobile theo dõi stock trái ác quỷ Blox Fruits (**Normal Stock** & **Mirage Stock**) theo thời gian thực và gửi **Push Notification** về điện thoại ngay khi xuất hiện trái người dùng đang theo dõi (watchlist).

## 1. Kiến trúc & Tech Stack

| Tầng | Công nghệ | Vai trò chính |
| :--- | :--- | :--- |
| **Mobile App** | React Native (Expo), TypeScript | App Android/iOS, test nhanh qua Expo Go, build `.apk` cài trực tiếp |
| **State & Data** | TanStack Query, Zustand, AsyncStorage | Cache dữ liệu stock, lưu watchlist & push token cục bộ |
| **Backend API** | ASP.NET Core 9 (Minimal API) | Cung cấp REST API, chạy Background Worker quét stock 24/7 |
| **Database** | SQLite (EF Core) | Nhẹ, dễ deploy miễn phí, lưu snapshot stock & danh sách device/watchlist |
| **Push Notification** | Expo Push Service | Gửi thông báo đẩy kèm âm thanh về thiết bị Android/iOS mà không cần cấu hình phức tạp |
| **Data Sources** | Provider Pattern (`fruityblox` + `fandom`) | Lấy dữ liệu chính từ `fruityblox.com/stock`, tự fallback sang `blox-fruits.fandom.com/wiki/Stock` |

---

## 2. Cơ chế lấy dữ liệu & chống spam thông báo

1. **Chu kỳ quét:** Background Worker (`BackgroundService`) chạy mỗi **60–120 giây**.
2. **Chiến lược 2 nguồn (Fallback):**
   - **Nguồn chính:** `https://fruityblox.com/stock` (ưu tiên cập nhật nhanh).
   - **Nguồn dự phòng:** `https://blox-fruits.fandom.com/api.php?action=parse&page=Stock&format=json` (MediaWiki API ổn định, ít bị chặn).
3. **Phát hiện stock mới (Diff & Hash):**
   - Chuẩn hóa tên trái (ví dụ: `kitsune`, `leopard`, `dough`, `dragon`) và tạo `snapshot_hash` cho từng loại (`normal` / `mirage`).
   - Chỉ khi `snapshot_hash` mới **khác** lần lưu gần nhất trong SQLite mới cập nhật DB và kích hoạt gửi Push Notification.
   - Đảm bảo không bao giờ gửi trùng thông báo giữa các lần quét.

---

## 3. Lộ trình triển khai (4 Giai đoạn)

### Giai đoạn 1: Backend API, Stock Scraper & Diff Engine
- [ ] Khởi tạo solution ASP.NET Core 9 (`backend/`) + EF Core SQLite.
- [ ] Thiết kế schema tối giản:
  - `stock_snapshots` (`id`, `stock_type` normal/mirage, `items_json`, `snapshot_hash`, `source_name`, `next_reset_utc`, `fetched_at_utc`).
  - `device_subscriptions` (`id`, `expo_push_token` unique, `watchlist_json`, `notify_normal`, `notify_mirage`, `is_active`, `updated_at_utc`).
  - `notification_logs` (`id`, `snapshot_id`, `device_id`, `matched_fruits_json`, `sent_at_utc`, `status`).
- [ ] Triển khai **Provider Pattern**:
  - `IStockSourceProvider` → `FruityBloxStockProvider` (chính) & `FandomWikiStockProvider` (dự phòng).
- [ ] Xây dựng `StockPollingWorker` (`BackgroundService`) quét định kỳ, tính hash, lưu snapshot và lọc danh sách trái khớp watchlist.
- [ ] Cung cấp các API:
  - `GET /api/v1/stock/latest` (trả Normal + Mirage stock, nguồn dữ liệu, thời gian reset dự kiến).
  - `GET /api/v1/fruits` (danh sách trái ác quỷ kèm độ hiếm / giá Beli để chọn watchlist).
  - `POST /api/v1/devices/subscribe` (đăng ký/cập nhật `expo_push_token` + danh sách trái muốn nhận thông báo).
  - `POST /api/v1/admin/test-push` (endpoint test bắn thông báo giả lập khi có trái hiếm lên kệ).

### Giai đoạn 2: Mobile App UI (React Native + Expo)
- [ ] Khởi tạo project Expo TypeScript (`mobile/`) + Expo Router (hoặc Bottom Tabs).
- [ ] Xây dựng **màn hình Stock** (2 tab: *Normal* & *Mirage*):
  - Đồng hồ đếm ngược tới lần reset tiếp theo (Normal: 4h, Mirage: 2h).
  - Hiển thị thẻ trái ác quỷ (tên, độ hiếm, giá Beli, badge đánh dấu nếu trái đó nằm trong Watchlist).
  - Pull-to-refresh và tự động refresh định kỳ.
- [ ] Xây dựng **màn hình Theo dõi (Watchlist)**:
  - Ô tìm kiếm + filter theo độ hiếm (*Mythical, Legendary, Rare...*).
  - Bật/tắt công tắc theo dõi từng trái và tùy chọn nhận thông báo từ *Normal* / *Mirage*.

### Giai đoạn 3: Tích hợp Push Notification (Expo Push Service)
- [ ] Cài đặt `expo-notifications`, `expo-device` và cấu hình kênh thông báo Android ưu tiên cao (âm thanh + rung).
- [ ] Xin quyền thông báo trên điện thoại, lấy `ExpoPushToken` gửi lên `POST /api/v1/devices/subscribe`.
- [ ] Hoàn thiện `ExpoPushNotificationSender` ở Backend gọi `https://exp.host/--/api/v2/push/send` theo batch.
- [ ] Test end-to-end trên điện thoại thật qua **Expo Go** bằng endpoint `POST /api/v1/admin/test-push` (ví dụ giả lập *Kitsune* vừa lên kệ Mirage).

### Giai đoạn 4: Đóng gói & Chạy 24/7
- [ ] Viết `backend/Dockerfile` để deploy Backend lên dịch vụ cloud miễn phí/giá rẻ (Render / Railway / VPS) chạy nền 24/7.
- [ ] Cấu hình `eas.json` và build file **`.apk`** cài trực tiếp lên điện thoại Android (không cần mở Expo Go nữa).
- [ ] Viết `README.md` ngắn gọn hướng dẫn chạy local và build APK.
