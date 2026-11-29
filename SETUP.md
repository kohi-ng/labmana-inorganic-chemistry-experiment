# Thiết lập và xuất bản LABMANA

Tài liệu này hướng dẫn chuẩn bị cấu hình Firebase cho LABMANA, những thông tin cần gửi để cấu hình ứng dụng, và các quyết định cần chốt trước khi đưa mã nguồn lên một GitHub repository riêng.

> **Không gửi mật khẩu Google, service-account JSON/private key, Gemini/Vertex API key hoặc Firebase App Check debug token.** Ứng dụng này dùng Firebase AI Logic; không cần khóa Gemini/Vertex đặt trong trình duyệt. Hướng dẫn cấu hình Firebase đầy đủ hơn nằm trong [`SETUP_AI.md`](SETUP_AI.md).

## 1. Chọn Firebase project

Có thể dùng lại Firebase project của TheoLab, nhưng chỉ nên làm vậy nếu bạn chấp nhận các dịch vụ sau được dùng chung:

- Firebase Authentication và danh sách người dùng.
- AI Logic usage, quota, billing và cảnh báo chi phí của Google Cloud project.
- Cấu hình enforcement của Firebase/App Check ở phạm vi project hoặc Firebase app.

Để tách quyền truy cập, hạn mức và chi phí, hãy tạo project Firebase riêng cho LABMANA. Nếu chọn dùng TheoLab, hãy thêm **một Web App mới tên LABMANA** vào cùng project; không chép `appId` của Web App TheoLab. Tài khoản Google chỉ dùng chung danh tính Firebase nếu hai ứng dụng ở cùng Firebase project và Google provider được bật trong project đó.

## 2. Lấy Firebase Web App config

Trong Firebase Console:

1. Chọn đúng Firebase project.
2. Mở **Project settings → General → Your apps**.
3. Nếu dùng lại TheoLab, chọn **Add app → Web** để tạo Web App riêng cho LABMANA. Nếu đã tạo app, chọn app LABMANA.
4. Mở phần **SDK setup and configuration** và chọn cấu hình dạng **Config**.
5. Lấy đúng năm trường dưới đây. Không gửi hay dán các tệp service account.

| Trường | Ví dụ hình dạng | Ghi chú |
|---|---|---|
| `apiKey` | `AIza...` | Firebase Web API key công khai; không phải Gemini API key. |
| `authDomain` | `my-project.firebaseapp.com` | Domain xác thực do Firebase cung cấp. |
| `projectId` | `my-project` | ID của project đang được chọn. |
| `messagingSenderId` | Chuỗi chữ số | Sao chép nguyên văn. |
| `appId` | `1:123456789:web:abc...` | Phải thuộc Web App LABMANA, không dùng appId của app khác. |

LABMANA hiện không cần `storageBucket`. Không thay các giá trị trên bằng OAuth client secret, service-account key hay API key của Gemini/Vertex.

## 3. Bật Google Authentication và AI Logic

Trong cùng project Firebase:

1. **Authentication → Sign-in method**: bật provider **Google**.
2. **Authentication → Settings → Authorized domains**: thêm `localhost` và domain sẽ dùng để chạy LABMANA. Với GitHub Pages, thêm hostname của tài khoản, ví dụ `kohi-ng.github.io` — không thêm đường dẫn `/ten-repo`.
3. Nếu dùng lại TheoLab, xác nhận tài khoản Google của bạn đã đăng nhập/tạo trong đúng Firebase project. Nếu chọn project mới, cần đăng nhập chủ một lần theo hướng dẫn trong `SETUP_AI.md` trước khi đóng đăng ký mới.
4. **AI Services → AI Logic → Get started**: chọn **Agent Platform Gemini API**.
5. Bật **Enforce authenticated-users mode**. Cần billing phù hợp, thường là gói Blaze.
6. Giữ đăng ký công khai bị tắt hoặc triển khai biện pháp chặn tạo tài khoản ở phía máy chủ. Hash email trong JavaScript chỉ là kiểm tra giao diện, không phải ranh giới bảo mật.

Nếu không thấy Agent Platform hoặc không xác nhận được enforcement, chưa nên phát hành tab AI. Làm theo các bước và lưu ý trong [`SETUP_AI.md`](SETUP_AI.md).

## 4. Đăng ký App Check cho LABMANA

App Check cần cấu hình cho Web App/domain LABMANA, kể cả khi dùng chung Firebase project với TheoLab:

1. Trong Google Cloud Console, tạo reCAPTCHA Enterprise key loại **Website** và khai báo hostname triển khai LABMANA.
2. Trong Firebase Console mở **App Check → Apps**, đăng ký Web App LABMANA bằng provider **reCAPTCHA Enterprise**.
3. Sao chép **site key** (khóa công khai) của cấu hình này. Không sao chép secret key và không dùng debug token làm site key.
4. Bật enforcement cho AI Logic sau khi xác nhận App Check hoạt động.
5. Khi thử local, ứng dụng có thể in debug token vào DevTools Console. Tự đăng ký token đó trong Firebase Console; không gửi token vào chat, issue, commit hay repository.

Site key phải cho phép đúng hostname triển khai. Nếu cần khóa reCAPTCHA riêng cho TheoLab và LABMANA, tạo riêng thay vì mở rộng domain không cần thiết.

## 5. Tạo hash Gmail chủ

Ứng dụng chỉ cần **SHA-256 của email chủ đã chuẩn hóa**, không cần email dạng chữ trong cấu hình. Trên trang an toàn, mở DevTools Console, thay email trong dòng đầu bằng Gmail dùng để đăng nhập rồi chạy:

```js
crypto.subtle.digest(
  "SHA-256",
  new TextEncoder().encode("email-cua-ban@gmail.com".trim().toLowerCase())
).then((bytes) =>
  console.log([...new Uint8Array(bytes)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join(""))
);
```

Kết quả là 64 ký tự hex. Kiểm tra email đúng, không có khoảng trắng thừa; chỉ gửi hash này, không gửi email nếu không muốn. Hash vẫn là cấu hình phía client và không thay thế quy tắc Authentication phía Firebase.

## 6. Thông tin cần gửi để cấu hình LABMANA

Gửi các mục **không bí mật** dưới đây trong cuộc trò chuyện hiện tại, hoặc tự điền chúng vào `js/ai/config.js`:

```text
Firebase apiKey:
Firebase authDomain:
Firebase projectId:
Firebase messagingSenderId:
Firebase appId (Web App LABMANA):
reCAPTCHA Enterprise site key (domain LABMANA):
SHA-256 Gmail chủ (64 ký tự hex):
Domain triển khai dự kiến (ví dụ: kohi-ng.github.io):
```

Trước khi gửi, có thể bỏ dòng `apiKey` khỏi tin nhắn và tự dán vào `js/ai/config.js` tại máy của bạn; nó là Web config công khai chứ không phải khóa server, nhưng nên giới hạn API/referrer trong Google Cloud. Không gửi:

- Mật khẩu Google, mã xác minh hoặc cookie đăng nhập.
- Service-account JSON, private key, OAuth client secret.
- Gemini/Vertex API key.
- App Check debug token.
- Thông tin thẻ thanh toán, mã OTP, hoặc dữ liệu thanh toán.

Nếu không muốn gửi các giá trị Firebase qua chat, hãy báo rằng bạn đã điền chúng cục bộ; có thể hướng dẫn kiểm tra mà không cần đọc lại giá trị. Đừng commit cấu hình chứa bất kỳ bí mật server-side nào.

## 7. Repository riêng và GitHub Pages

Repository LABMANA đã được tạo và đẩy mã nguồn lên:

- URL: <https://github.com/kohi-ng/labmana-inorganic-chemistry-experiment>
- Owner: `kohi-ng`
- Nhánh mặc định: `main`
- Visibility: **Private**
- GitHub Pages: chưa bật.

Để bật Pages, mở **Settings → Pages**, chọn **Deploy from a branch**, nhánh `main` và thư mục **`/ (root)`**, rồi lưu cấu hình. GitHub Pages cho private repository có thể phụ thuộc gói/tài khoản/org. Nếu muốn công khai repository, hãy chủ động đổi visibility sau khi rà soát toàn bộ nội dung và giới hạn Firebase API key; Firebase Web App config vẫn sẽ hiển thị công khai khi ứng dụng chạy trên web. Không bật Pages trước khi domain được thêm vào Firebase Authorized domains và reCAPTCHA Enterprise.

Không gửi token GitHub vào chat. Để chuyển sang một repository khác trong tương lai, cần chốt GitHub owner, tên repository, visibility và có bật Pages hay không trước khi push.

## 8. Kiểm tra trước khi public hoặc bật GitHub Pages

- Mở trang đọc và xác nhận 108 câu hỏi vẫn tải được.
- Trước khi cấu hình Firebase, tab AI phải hiện hướng dẫn thiết lập và không tải Firebase SDK.
- Sau cấu hình, kiểm tra đăng nhập Google chủ, AI Logic, App Check và Authenticated-users mode.
- Xác nhận tài khoản khác không thể tạo tài khoản mới hoặc dùng AI.
- Đặt quota/rate limit và billing budget; cảnh báo budget không tự giới hạn chi tiêu.
- Kiểm tra Git diff/file list để không đưa debug token, private key, email chủ hoặc credential khác lên GitHub.
- Chỉ bật GitHub Pages sau khi quyết định visibility và kiểm tra domain đã thêm vào Authorized domains và reCAPTCHA.
