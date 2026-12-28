# Ads Tracker V1.3

Build bằng GitHub Actions như V1.2 (Gradle assembleDebug). Vào Cài đặt → Automated Rules Facebook, chọn tài khoản và Tải lại.
- Meta API v27.0: GET/POST act_ID/adrules_library; GET/POST/DELETE ID; GET ID/history.
- Tạo rule ở trạng thái DISABLED; bật sau khi kiểm tra cấu hình. Bật, tắt, xóa và lưu đều có hộp xác nhận.
- Sửa theo từng nhóm trường thay đổi; giữ các trường nâng cao đã đọc. Kiểm tra lại rule trước khi cập nhật.
- Field và giá trị theo Meta Ad Rules API, không nhất thiết trùng tên với Insights. Ví dụ cost_per_link_click, link_ctr, link_click; result/cost_per là kết quả theo mục tiêu, không mặc định là Purchase/CPA Purchase. Với rule Purchase/ROAS đặc thù, kiểm tra field thật của rule từ Ads Manager. Giá trị tiền theo đơn vị nhỏ nhất của tài khoản. JSON dùng chuỗi có dấu nháy, số không cần dấu nháy, danh sách dùng mảng.
- Cấu hình nâng cao (trigger, execution_options, lịch CUSTOM) chỉnh qua JSON. Meta kiểm tra tính hợp lệ; một số hành động/điều kiện có thể bị hạn chế theo tài khoản, quyền hoặc loại rule. Meta có thể từ chối tắt quảng cáo bằng điều kiện chi phí (2703).
- Token cần quyền ads_management và quyền thích hợp trên tài khoản. Không nhúng token vào source.
- Cảnh báo Purchase nền, icon, phân trang và Link Click V1.2 được giữ nguyên. Rule nội bộ ở tab Cảnh báo không đồng bộ lên Meta.

Kiểm tra: node tests/automated-rules-api.cjs. Có kèm smoke test Playwright (cần cài Playwright và Chromium, đặt CHROMIUM nếu khác mặc định); môi trường tạo gói này thiếu Chromium thực thi và Android SDK, chưa chạy UI test hay build APK. Chưa dùng token Facebook thật.
