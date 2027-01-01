# Blox Fruit Stock Tracker

Ứng dụng di động theo dõi **Normal Stock** (4h) & **Mirage Stock** (2h) trong Blox Fruits theo thời gian thực, xem lịch sử stock gần đây và nhận **Push Notification** qua Expo Push Service ngay khi trái trong Watchlist lên kệ.

- **Backend (`backend/`):** ASP.NET Core 9 Minimal API + EF Core SQLite + `BackgroundService` quét stock tự động theo Provider Pattern (`FruityBlox` → `Gamersberg` → `Fandom Wiki`).
- **Mobile (`mobile/`):** React Native (Expo + TypeScript) + TanStack Query + Zustand + AsyncStorage + Expo Notifications.

---

## 1. Chạy thử trên máy tính (Local)

### Khởi chạy Backend
```powershell
cd backend
dotnet run --urls http://0.0.0.0:5099
```
Các endpoint chính:
- `GET /health`
- `GET /api/v1/stock/latest`
- `GET /api/v1/stock/history?type=normal|mirage|all&limit=10`
- `GET /api/v1/fruits`
- `POST /api/v1/devices/subscribe`
- `POST /api/v1/admin/test-push`

### Khởi chạy Mobile App
```powershell
cd mobile
npm install
# Mở bản xem trước ngay trên trình duyệt laptop (http://localhost:8081)
npx expo start --web
# Hoặc chạy cho điện thoại qua Expo Go (cùng Wi-Fi)
npx expo start
```
> Khi test trên điện thoại qua mạng LAN, mở biểu tượng **⚙️** trong app → nhập `http://<IP_LAN_MAY_TINH>:5099` → bấm **Kiểm tra** rồi **Lưu & Tải lại**.

---

## 2. Deploy Backend 24/7 miễn phí lên Render

Repo đã kèm sẵn `backend/Dockerfile` và `render.yaml` ở thư mục gốc.

1. Đẩy toàn bộ dự án lên GitHub.
2. Đăng nhập [Render](https://render.com) → chọn **New +** → **Blueprint** → chọn repo GitHub của bạn.
3. Render sẽ tự đọc `render.yaml` và tạo dịch vụ **Free Web Service** (`blox-fruit-stock-api`, Docker runtime, health check `/health`).
4. Sau khi deploy xong, ghi lại URL HTTPS của bạn (ví dụ: `https://blox-fruit-stock-api.onrender.com`) và kiểm tra thử `https://blox-fruit-stock-api.onrender.com/health`.

### Giữ Render Free Web Service thức 24/7 bằng `cron-job.org`
Gói Free của Render sẽ tự ngủ sau 15 phút không có request HTTP (khi ngủ, Background Worker cũng tạm dừng). Để giữ Backend quét stock 24/7:
1. Tạo tài khoản miễn phí tại [cron-job.org](https://cron-job.org).
2. Chọn **Create Cronjob**:
   - **Title:** `Keep Blox Fruit Stock Backend Awake`
   - **URL:** `https://<ten-app-cua-ban>.onrender.com/health`
   - **Execution schedule:** chọn mỗi **10 phút** (`*/10 * * * *`).
3. Lưu và bật Cronjob.

> **Lưu dữ liệu vĩnh viễn miễn phí với PostgreSQL (Neon.tech):**
> Gói Free của Render dùng ổ đĩa tạm (ephemeral), nên nếu dùng SQLite mỗi lần Render khởi động lại sẽ mất danh sách thiết bị đã đăng ký. Backend đã hỗ trợ tự động chuyển sang **PostgreSQL** khi có biến môi trường `DATABASE_URL`:
> 1. Tạo project miễn phí tại [neon.tech](https://neon.tech) (đăng nhập bằng GitHub) → copy chuỗi **Connection string** (`postgresql://...`).
> 2. Vào **Render Dashboard → `blox-fruit-stock-api` → Environment** → thêm biến `DATABASE_URL` = chuỗi `postgresql://...` vừa copy → bấm **Save Changes**.
> 3. Kiểm tra lại `https://<ten-app>.onrender.com/health` thấy `"databaseProvider": "postgresql"` là thành công (xem lịch sử gửi push tại `/api/v1/admin/notification-logs`).

---

## 3. Build file `.apk` cài trực tiếp lên điện thoại Android (EAS Build)

`mobile/eas.json` và `mobile/app.json` (`package: com.ngocson.bloxfruitstock`, quyền `POST_NOTIFICATIONS`) đã được cấu hình sẵn.

1. Cài đặt hoặc dùng trực tiếp EAS CLI và đăng nhập tài khoản Expo (miễn phí):
   ```powershell
   cd mobile
   npx eas-cli login
   ```
2. Khởi tạo dự án EAS (tự động gắn `extra.eas.projectId` vào `app.json` để nhận Push Notification thật trên Android):
   ```powershell
   npx eas-cli init
   ```
3. Build file `.apk` bằng profile `preview`:
   ```powershell
   npx eas-cli build -p android --profile preview
   ```
4. Sau khi EAS build xong (khoảng 5–10 phút), tải file `.apk` từ link/QR trả về và cài trực tiếp lên điện thoại Android.
5. Mở app trên điện thoại:
   - Cấp quyền **Thông báo** khi hệ thống hỏi.
   - Bấm biểu tượng **⚙️** → dán URL Render (ví dụ `https://blox-fruit-stock-api.onrender.com`) → bấm **Kiểm tra** → **Lưu & Tải lại**.
   - Chọn các trái muốn săn ở tab **Watchlist**, rồi quay lại **⚙️** bấm **Gửi thông báo test (Kitsune)** để xác nhận thông báo đẩy hoạt động ngay trên điện thoại.
