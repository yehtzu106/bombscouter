# 💣 BOMBSCOUTER — Hướng Dẫn Cài Đặt & Chạy Game

> **Dò mìn × Xếp hình** — Game giải đố logic 2D phong cách GameBoy Pixel Art (4 sắc độ xanh).  
> **Nhóm 1:** Vũ Nhật Minh · Yeh Tzu · **GVHD:** Phan Trần Minh Khuê

---

## 📦 1. File APK Đã Build Sẵn (Cài Trực Tiếp Lên Điện Thoại Android)

- **Đường dẫn file APK:** `output/BombScouter-v1.0.apk` (đã ký chuẩn APK Signature Scheme v2, sẵn sàng cài đặt ngay)
- **Dung lượng:** ~52 KB (siêu nhẹ, 100% offline, không quảng cáo)
- **Yêu cầu hệ thống:** Android 7.0 (API 24) trở lên, màn hình khóa dọc chơi 1 tay.

### Cách A — Cài trực tiếp lên điện thoại Android (Không cần máy tính)
1. Copy file `output/BombScouter-v1.0.apk` sang điện thoại (qua cáp USB, Google Drive, Zalo, Telegram hoặc AirDrop/Quick Share).
2. Mở ứng dụng **Quản lý tệp (Files)** trên điện thoại và chạm vào file `BombScouter-v1.0.apk`.
3. Nếu Android hiện cảnh báo bảo mật, chọn **Cài đặt (Settings)** → bật **Cho phép từ nguồn này (Install unknown apps)**.
4. Nhấn **Cài đặt (Install)** → sau khi xong nhấn **Mở (Open)** để chơi ngay!

### Cách B — Cài qua cáp USB hoặc máy ảo Android Emulator bằng ADB
Mở PowerShell tại thư mục dự án và chạy:

```powershell
adb devices
adb install -r "output\BombScouter-v1.0.apk"
adb shell am start -n com.nhom1.bombscouter/.MainActivity
```

---

## 💻 2. Chơi Thử Nhanh Trên Trình Duyệt PC (Không Cần Build Lại)

Mở trực tiếp file:
`app/src/main/assets/www/index.html`

bằng Chrome / Edge (nhấn `F12` → bật **Toggle Device Toolbar** chọn kích thước điện thoại dọc như Pixel 7 / iPhone 14 để trải nghiệm đúng tỉ lệ màn hình dọc).

---

## 🛠️ 3. Hướng Dẫn Mở Source Code & Tự Build Lại APK

### Cách 1 — Build bằng dòng lệnh Gradle (PowerShell)
Yêu cầu: Đã cài **JDK 17+** và **Android SDK** (đã có sẵn trên máy này).

```powershell
cd C:\Users\dinhd\.gemini\antigravity\scratch\bombscouter
.\gradlew.bat assembleDebug
```

File APK mới sẽ được tạo tại:
`app\build\outputs\apk\debug\app-debug.apk`

### Cách 2 — Mở và chạy bằng Android Studio
1. Mở **Android Studio** → chọn **Open** → trỏ tới thư mục `C:\Users\dinhd\.gemini\antigravity\scratch\bombscouter`.
2. Đợi Gradle sync hoàn tất (vài giây).
3. Chọn thiết bị thật (đã bật *USB Debugging*) hoặc **Android Emulator** → nhấn nút **Run ▶**.
4. Để xuất file APK: vào menu **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

---

## 🧪 4. Chạy Bộ Unit Test Logic & Kiểm Định CSP

Chạy lệnh sau bằng Node.js để kiểm thử toàn bộ luật chơi (khối đầu an toàn FR-08, đếm bom 8 ô lân cận FR-02, nổ bom & tính Mạng % FR-03, tự động reset khay khi bế tắc FR-09, phân định Good/Bad Ending ≤20% FR-11, chế độ Đếm giờ FR-12, tự lưu/khôi phục <100ms NFR-01, và kiểm định thuật toán CSP <10ms NFR-04):

```powershell
node tests\engine.test.js
```

---

## 🎮 5. Tóm Tắt Cơ Chế Đã Triển Khai

| Hạng mục | Chi tiết |
|---|---|
| **3 Stage** | Stage 1 (`3×3`, 2 bom), Stage 2 (`6×6`, 6 bom), Stage 3 (`9×9`, 15 bom) |
| **2 Chế độ chơi** | **Thường** (không giới hạn thời gian) & **Đếm giờ** (90s / 105s / 120s) |
| **Khối đầu an toàn (FR-08)** | Khối đầu tiên không bao giờ kích nổ bom; sinh bản đồ kèm kiểm định **CSP (< 10ms)** |
| **Khay 3 khối & Kéo thả** | Kéo thả có **bù trừ cảm ứng +35dp** chống che ngón tay, khung viền nhấp nháy 8-bit, **không có nút reset thủ công**, tự động tái nạp khay khi bế tắc (FR-09) |
| **Đánh dấu nghi ngờ** | Chạm vào ô trống trên lưới để gắn/bỏ dấu **(!)** hỗ trợ suy luận |
| **Bom nổ & Mạng (%)** | Nổ bom kích hoạt hiệu ứng pixel + âm thanh 8-bit + **rung xúc giác (Haptic)**; `Mạng (%) = (Tổng bom - Bom đã nổ) / Tổng bom × 100`; ván tiếp tục cho tới khi Mạng về 0% |
| **Good / Bad Ending** | **Good Ending:** Giải mã xong với tỉ lệ bom nổ `≤ 20%` (hoạt cảnh đoàn quân hành quân thắng lợi) · **Bad Ending:** Nổ `> 20%`, Mạng `0%`, hoặc hết giờ (còi báo động 8-bit) |
| **Offline & Tự lưu** | Chơi offline 100%, tự lưu/khôi phục ván đang chơi qua Android `SharedPreferences` (< 100ms) |
