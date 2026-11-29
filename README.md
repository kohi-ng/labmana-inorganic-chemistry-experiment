# LABMANA · Vấn đáp Hóa học vô cơ

## Chạy tại máy

Mở thư mục này bằng VS Code, cài tiện ích **Live Server** nếu chưa có, sau đó nhấp phải `index.html` và chọn **Open with Live Server**. Có thể mở `index.html` trực tiếp bằng trình duyệt; dữ liệu sách được nạp từ `data/content.js`. Cần có kết nối Internet để tải KaTeX, marked và font Inter.

## Deploy GitHub Pages

Đẩy các tệp của thư mục lên repository GitHub. Mở **Settings → Pages**, chọn **Deploy from a branch**, chọn nhánh chứa `index.html` (thường là `main`) và thư mục **`/ (root)`**, rồi lưu cấu hình.

Trước khi tạo repository và cấu hình triển khai, xem [SETUP.md](SETUP.md) để biết các giá trị Firebase cần chuẩn bị và cách xuất bản an toàn.

## Trợ lý AI

Tab AI cần Firebase AI Logic và App Check. Để cấu hình project riêng, đăng nhập chủ và triển khai an toàn trên GitHub Pages, xem [SETUP_AI.md](SETUP_AI.md). Khi chưa cấu hình, tab AI chỉ hiện hướng dẫn và trang đọc sách vẫn hoạt động.
