# Cấu hình trợ lý AI

Tab AI dùng Firebase AI Logic với Agent Platform Gemini API. Firebase SDK được nạp động khi mở tab AI; trang đọc sách vẫn hoạt động khi các giá trị trong `js/ai/config.js` còn là mẫu. Không cần cài npm hoặc thêm bước build.

> Hướng dẫn này không tạo Firebase project hay bật dịch vụ thay bạn. Hãy hoàn tất thiết lập trong Console trước khi điền cấu hình vào repo công khai. Đừng đưa email chủ, debug token, service-account key hoặc bí mật khác vào mã nguồn.

## 1. Tạo Firebase project riêng

1. Mở [Firebase Console](https://console.firebase.google.com/) và tạo project riêng, ví dụ `labmana-ai`. Không dùng project chứa dữ liệu hay dịch vụ production khác.
2. Không cần bật Firestore, Storage hoặc Hosting.
3. Vào **Project settings → General → Your apps**, đăng ký một **Web app**.
4. Sao chép cấu hình Web app. Điền các trường `apiKey`, `authDomain`, `projectId`, `messagingSenderId` và `appId` vào `CONFIG.firebase` trong `js/ai/config.js`. Đây là Firebase Web App config, không phải khóa Vertex/Gemini. Không thêm service account hay server credential.

## 2. Bật billing và Agent Platform

1. Nâng project lên gói **Blaze** và liên kết tài khoản thanh toán. Agent Platform Gemini API yêu cầu billing; Gemini 4 Neon, Carbon và Argon cũng yêu cầu Blaze.
2. Trước khi dựa vào credit dùng thử **$300**, đọc lại [FAQ về Gemini API trong Vertex AI / Agent Platform](https://firebase.google.com/docs/ai-logic/faq) và trang giá hiện tại. Cách áp dụng credit cho Agent Platform đã thay đổi từ 16/11/2026; credit không thay thế giới hạn chi phí.
3. Trong Firebase Console mở **AI Services → AI Logic → Get started**, chọn **Agent Platform Gemini API**. Không chọn Gemini Developer API.
4. Mở **AI Services → AI Logic → Settings** và bật **Enforce authenticated-users mode**. Không bật Gemini Live API trong ứng dụng web này.

Tên và vị trí các mục Console có thể thay đổi. Nếu không thấy Agent Platform hoặc authenticated-users mode, dừng lại và kiểm tra tài liệu Firebase hiện hành thay vì chọn một backend khác.

## 3. Thiết lập Authentication chỉ cho chủ

1. Mở **Authentication → Sign-in method** và bật **Google**. Không bật provider khác.
2. Trong **Authentication → Settings → Authorized domains**, thêm `localhost` và `<tên-tài-khoản>.github.io` (thay bằng domain Pages thật). Không thêm wildcard.
3. Đăng nhập ít nhất một lần bằng Gmail chủ để tạo tài khoản Firebase Auth.
4. Vào **Authentication → Settings → User actions** và tắt **Enable create (sign-up)** / cho phép tạo tài khoản mới, nếu mục này có trong Console. Hãy xác nhận tài khoản chủ vẫn đăng nhập được sau khi tắt.
5. Nếu project không có thiết lập tắt tạo tài khoản, **không coi hash email phía trình duyệt là biện pháp bảo vệ**. Identity Platform có thể hỗ trợ blocking function kiểm tra trước khi tạo tài khoản; việc nâng cấp Identity Platform và triển khai function cần được chủ project quyết định và cấu hình riêng. Chưa có cơ chế chặn tạo tài khoản ở phía máy chủ thì chưa nên phát hành tab AI công khai.

Mã SHA-256 trong `config.js` chỉ giúp báo lỗi sớm và không hiển thị email nguyên văn. Người dùng có thể sửa JavaScript công khai; vì vậy hash này không phải khóa truy cập. Phía Firebase phải từ chối tạo tài khoản mới, AI Logic phải yêu cầu Firebase Auth, và App Check phải ở trạng thái Enforced.

## 4. Bật App Check

1. Trong Google Cloud Console, tạo khóa **reCAPTCHA Enterprise** loại **Website** cho domain Pages thật, ví dụ `<tên-tài-khoản>.github.io`. Không thêm `localhost` vào danh sách domain của khóa production.
2. Trong Firebase Console mở **App Check → Apps**, đăng ký Web app với provider **reCAPTCHA Enterprise**, rồi dán site key vào `recaptchaSiteKey` trong `js/ai/config.js`.
3. Bật enforcement cho **AI Logic** trong App Check và xác nhận Console hiển thị trạng thái **Enforced**. Không gỡ enforcement để xử lý lỗi tạm thời.
4. Khi chạy local qua `http://localhost` hoặc `http://127.0.0.1`, mã đặt `FIREBASE_APPCHECK_DEBUG_TOKEN = true` trước khi khởi tạo App Check. Mở DevTools Console, sao chép token debug được in ra, rồi đăng ký token tại **App Check → Apps → Manage debug tokens**.
5. Debug token có quyền gọi dịch vụ như ứng dụng hợp lệ. Không commit token, không gửi token vào chat/issue và không dùng token debug trên domain production. Nếu token bị lộ, thu hồi nó trong Console.

Không dùng `file://` để kiểm tra đăng nhập. Dùng Live Server hoặc một máy chủ HTTP local, đồng thời thêm domain local vào Authorized domains như bước trên.

## 5. Tạo hash Gmail chủ và điền cấu hình

Mở DevTools Console trên trang an toàn, thay địa chỉ dưới đây bằng Gmail chủ, chạy lệnh rồi sao chép chuỗi hex 64 ký tự:

```js
crypto.subtle.digest(
  "SHA-256",
  new TextEncoder().encode("email-cua-toi@gmail.com".trim().toLowerCase())
).then((bytes) =>
  console.log([...new Uint8Array(bytes)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join(""))
);
```

Chỉ dán hash, không dán Gmail, vào `ownerEmailSha256` trong `js/ai/config.js`. Thay các giá trị mẫu Firebase và reCAPTCHA bằng giá trị của project riêng. Đừng đăng nội dung config đã điền lên issue hoặc chia sẻ công khai; Firebase Web App config không phải service-account secret nhưng vẫn phải giới hạn API theo hướng dẫn Firebase.

## 6. Hạn mức và chi phí

1. Đặt quota/rate limit thấp cho AI Logic hoặc API liên quan nếu Console cho phép, ví dụ 10–20 yêu cầu/phút.
2. Tạo budget và email cảnh báo trong **Google Cloud Billing → Budgets & alerts**. Budget cảnh báo không phải mức trần chi tiêu tự động.
3. Theo dõi usage sau khi thử model mới. Neon, Carbon và Argon có thể có chi phí khác đáng kể so với Hydrogen.
4. Giới hạn 20 MB trong trình duyệt ngăn request quá lớn; nó không thay thế quota hoặc kiểm soát chi phí ở project.

## 7. Danh mục model và SDK

- Mã hiện ghim Firebase JS SDK `13.3.0` trong URL `gstatic`; không dùng `latest`. Bản này được chọn theo yêu cầu ổn định hơn 14 ngày tại thời điểm đối chiếu.
- Danh mục model trong `js/ai/models.js` được ghi ngày `2026-11-29`. Hãy rà lại [Firebase AI Logic supported models](https://firebase.google.com/docs/ai-logic/models) định kỳ và trước khi đổi model ID; model có thể đổi tên, yêu cầu Blaze hoặc dừng hoạt động.
- Có thể thêm Model ID mới trong popover. Model ID tùy chỉnh chỉ được lưu trong localStorage của trình duyệt và vẫn phải được Agent Platform hỗ trợ.
- Khi cập nhật SDK, kiểm tra lại các URL CDN cho `firebase-app.js`, `firebase-auth.js`, `firebase-app-check.js` và `firebase-ai.js`; giữ chúng cùng một phiên bản đã ghim.

## 8. Những điều không bao giờ làm

- Không commit service-account key, private key, debug token hoặc credential máy chủ.
- Không đặt Vertex/Gemini API key trong trình duyệt; chỉ dùng Firebase AI Logic.
- Không bật đăng ký tài khoản công khai cho project này.
- Không tắt hoặc gỡ App Check enforcement để “sửa nhanh”.
- Không coi hash email trong JavaScript là quyền kiểm soát truy cập phía máy chủ.
- Không lưu tệp đính kèm hoặc nội dung nhạy cảm vào localStorage. Ứng dụng chỉ lưu tối đa 50 tin nhắn chữ; tệp chỉ tồn tại trong phiên hiện tại.

## 9. Kiểm tra trước khi phát hành

### Kiểm tra trong ứng dụng

1. Trước khi cấu hình Firebase, mở sách và xác nhận trang đọc vẫn dùng được; mở `AI` phải hiện hướng dẫn cấu hình, không hiện nút đăng nhập và không tải Firebase SDK.
2. Sau khi cấu hình, đăng nhập tài khoản chủ và gửi một câu hỏi ngắn. Xác nhận câu trả lời stream, công thức hiển thị và nút **Dừng** hoạt động.
3. Đăng xuất rồi thử Gmail khác. Tài khoản không khớp phải bị đăng xuất và nhận thông báo không được phép.
4. Chọn một câu, một bài và cả cuốn sách trong mục lục AI; kiểm tra chip, lựa chọn phần câu hỏi/trả lời, ước lượng token và việc gỡ chip.
5. Bôi đen một đoạn trong sách, bấm **Hỏi AI**, xác nhận chip giữ đúng nguyên văn và vị trí.
6. Gửi một ảnh và một PDF. Ảnh phải được chuyển sang JPEG, tối đa 1600 px, chất lượng 0.85 và tối đa 7 MB ở dạng mã hóa. Thử tệp khiến toàn request vượt 20 MB; phải bị chặn trước khi gọi model.
7. Chọn **Cuộc trò chuyện mới**: lịch sử hội thoại bị xóa, chip ngữ cảnh vẫn giữ nguyên.
8. Thử các model hiện hành. Khi có 429/500/503, giao diện phải báo model dự phòng đã dùng; lỗi 404 phải nêu model và không tự thử model khác.
9. Kiểm tra ở màn hình rộng 360 px: không có cuộn ngang toàn trang; thanh nhập, popover và mục lục dùng được bằng thao tác chạm.

### Kiểm tra thủ công trong Firebase Console

1. Sau khi tắt đăng ký, thử đăng nhập bằng Gmail khác: Firebase không được tạo tài khoản mới.
2. Thử gọi AI Logic khi chưa đăng nhập: phải bị từ chối.
3. Mở một trang trên domain không đăng ký và thử gọi AI Logic: App Check phải từ chối.
4. Xác nhận App Check và authenticated-users mode đều đang **Enforced**.
5. Kiểm tra repo không chứa Gmail chủ dạng chữ thường, API key Vertex/Gemini, service-account key hoặc debug token.

