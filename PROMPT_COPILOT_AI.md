# PROMPT 2 CHO GITHUB COPILOT (VS Code, Agent mode): THÊM TAB AI

> **Cách dùng:** mở dự án đọc sách đã làm xong, mở Copilot Chat → **Agent** → dán toàn bộ phần bên dưới đường kẻ. Trước đó hãy **thay `data/content.js` bằng bản mới** (đã sửa lỗi chữ đậm `**` hiện thô và đổi "98 câu" thành "108 câu").
>
> Số liệu model, tên API và cảnh báo bên dưới được đối chiếu với tài liệu Firebase AI Logic ngày **29/11/2026**.

---

## 0. Việc cần làm

Thêm vào trang đọc sách tĩnh hiện có một **tab AI** (chat Gemini đa phương thức) với các yêu cầu:

1. **Nút `AI` ở góc trên bên phải, sát lề** trên topbar. Khi đang ở tab AI, nút đó đổi thành **`‹ Quay về`** và đưa người dùng về đúng chỗ đang đọc.
2. Bấm `AI` → nếu chưa đăng nhập thì hiện **nút "Đăng nhập bằng Google"**; đăng nhập đúng Gmail chủ là **dùng được ngay**.
3. Tab AI giống tab AI của app LabMana (https://github.com/kohi-ng/LabMana, nhánh `Simple-Version`, file `js/tabs/ai.js`): khung chat kiểu Gemini, thanh nhập bo tròn ở đáy, nút chọn model, công tắc **"Chèn ngữ cảnh"**, popover tinh chỉnh.
4. **Chèn ngữ cảnh từ sách:** mặc định tự gắn câu đang đọc; có thể chọn thêm bất kỳ câu, bài, hoặc cả cuốn bằng **mục lục** (chạm logo `LABMANA` trong tab AI), hoặc bôi đen một đoạn chữ khi đọc để hỏi riêng đoạn đó (mục 6).
5. **Danh sách model:** tất cả model Gemini đa phương thức còn chạy được tới hôm nay (mục 4).
6. **Bảo mật:** chỉ **một Gmail của chủ** dùng được; dùng Vertex AI (nay gọi là *Agent Platform Gemini API*) qua **Firebase AI Logic**, **không có API key hay service account nào trong mã** (mục 2, 3).

Phong cách giao diện giữ nguyên như trang đọc sách hiện tại: nền trắng, đường kẻ mảnh, một màu nhấn xanh `#1a73e8`, chữ thay icon, font Inter, mobile-first.

**Quy tắc làm việc:** đọc code hiện có (`index.html`, `css/style.css`, `js/app.js`, `js/render.js`) **trước khi sửa**; không đụng vào `data/content.js`; không đổi hành vi của phần đọc sách ngoài topbar; làm tuần tự theo mục 9 và cho tôi xem sau mỗi bước.

---

## 1. Cảnh báo quan trọng (đọc kỹ, các mẫu code cũ sẽ lỗi)

Dự án tham khảo https://github.com/kohi-ng/TheoLab dùng mẫu cũ. **Không chép nguyên.** Những điểm đã đổi:

- **`VertexAIBackend` đã bị gỡ ở Firebase JS SDK 13.0.0.** Dùng **`AgentPlatformBackend`** (có từ SDK 12.17.0). Vị trí mặc định là `global`, đúng ý muốn.
- **Gemini 3.x và 4.x bỏ `temperature`, `topK`, `topP`, `frequencyPenalty`, `presencePenalty`, `candidateCount`.** Chúng bị bỏ qua, riêng `presencePenalty` còn gây lỗi 400. **Tuyệt đối không gửi các tham số này.** Chỉ dùng `maxOutputTokens` và `thinkingConfig`.
- **Suy luận (thinking):** dòng Gemini 3.x luôn suy luận, không tắt được. Điều khiển bằng `thinkingConfig: { thinkingLevel }` với `LOW | MEDIUM | HIGH`. **`gemini-3.8-flash` và `gemini-3.7-flash` không hỗ trợ `MINIMAL`** (lỗi 400), nên đừng đưa `MINIMAL` vào giao diện. Kiểm tra tên trường chính xác trong file kiểu (`.d.ts`) của SDK sau khi cài.
- **App Check đã bị Firebase tự động bắt buộc cho AI Logic từ 02/11/2026.** Web phải đăng ký nhà cung cấp chứng thực thật (reCAPTCHA Enterprise), localhost dùng debug token.
- **Chế độ "Authenticated-users" của AI Logic chặn Gemini Live API trên web.** Vì vậy **không đưa Live API vào** dự án này.
- **Tên miền & backend:** *Vertex AI* đã đổi thương hiệu thành *Gemini Enterprise Agent Platform*. Console và docs dùng tên mới. Dịch vụ cần **gói Blaze (trả theo mức dùng)**.

## 2. Mô hình bảo mật (hai lớp, ghi rõ trong `SETUP_AI.md`)

Trang này là **web tĩnh công khai** (GitHub Pages) nên mọi thứ trong JS đều xem được. **Kiểm tra email ở trình duyệt chỉ là tiện lợi, không phải ổ khóa.** Ổ khóa thật nằm ở phía Firebase:

| Lớp | Ở đâu | Tác dụng |
|---|---|---|
| Kiểm tra email trong mã | `js/ai/auth.js` | Báo lỗi sớm, tự đăng xuất tài khoản lạ |
| **Tắt đăng ký tài khoản mới** | Firebase Console → Authentication → Settings → User actions → tắt *Enable create (sign-up)* (sau khi tài khoản của chủ đã đăng nhập lần đầu) | Chỉ tài khoản của chủ tồn tại; người lạ đăng nhập Google cũng không tạo được tài khoản |
| **Authenticated-users mode** | Console → AI Services → AI Logic → Settings | Mọi lời gọi AI phải kèm Firebase Auth |
| **App Check (reCAPTCHA Enterprise), ở chế độ enforced** | Console → App Check | Chặn gọi từ nguồn không phải trang của chủ |
| **Hạn mức theo người dùng + cảnh báo ngân sách** | AI Logic Settings / Google Cloud Billing | Chặn tốn tiền ngoài ý muốn |

Nếu console của tôi không có mục tắt đăng ký, hãy ghi trong `SETUP_AI.md` cách thay thế (nâng cấp Identity Platform và dùng blocking function), nhưng **không tự làm** nếu chưa hỏi tôi.

Hash email chủ bằng SHA-256 để không phơi nguyên văn email trong repo công khai (đây chỉ chống thu thập email, không phải bảo mật). Lệnh tạo hash chạy trong console trình duyệt:

```js
crypto.subtle.digest('SHA-256', new TextEncoder().encode('email-cua-toi@gmail.com'.toLowerCase()))
  .then(b => console.log([...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')));
```

## 3. Cấu trúc thư mục và công nghệ

Vẫn là **HTML/CSS/JS thuần, không build, không npm cho sản phẩm**. Firebase nạp bằng ESM từ CDN `gstatic`, **chỉ nạp khi bấm nút AI** (import động) để trang đọc sách vẫn nhẹ.

```
vandap-hoa-vo-co/
├─ js/ai/
│  ├─ config.js     # firebaseConfig + ownerEmailSha256 + recaptchaSiteKey (giá trị mẫu, tôi tự điền)
│  ├─ models.js     # danh mục model (mục 4)
│  ├─ auth.js       # khởi tạo Firebase lười, đăng nhập/đăng xuất, kiểm tra chủ
│  ├─ client.js     # gọi AI Logic: stream, đính kèm, dự phòng model, ánh xạ lỗi
│  ├─ context.js    # gom ngữ cảnh từ window.BOOK (mục 6)
│  └─ ui.js         # dựng tab AI, sự kiện
├─ css/ai.css
├─ SETUP_AI.md      # hướng dẫn cấu hình Firebase cho tôi (mục 8)
└─ (các file hiện có giữ nguyên, chỉ sửa index.html, css/style.css, js/app.js)
```

**Phiên bản Firebase:** chạy `npm view firebase version` và `npm view firebase time --json` để chọn bản `13.x` **ổn định mới nhất đã phát hành quá 14 ngày**, **ghim đúng số phiên bản** trong URL, ví dụ `https://www.gstatic.com/firebasejs/<VERSION>/firebase-app.js` (và `firebase-auth.js`, `firebase-app-check.js`, `firebase-ai.js`). Dùng `curl -I` kiểm tra từng URL trả 200 trước khi chốt. Không dùng `latest`.

**Khởi tạo (thứ tự bắt buộc):** `initializeApp` → `initializeAppCheck` → `getAuth` → `getAI`.

```js
// js/ai/auth.js (gợi ý, hoàn thiện)
const V = '<VERSION>', B = `https://www.gstatic.com/firebasejs/${V}`;
let svc;
export async function getServices() {
  if (svc) return svc;
  const [{ initializeApp }, auth, ac, ai] = await Promise.all([
    import(`${B}/firebase-app.js`), import(`${B}/firebase-auth.js`),
    import(`${B}/firebase-app-check.js`), import(`${B}/firebase-ai.js`),
  ]);
  const app = initializeApp(CONFIG.firebase);
  if (['localhost', '127.0.0.1'].includes(location.hostname)) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true; // chỉ khi chạy local
  ac.initializeAppCheck(app, { provider: new ac.ReCaptchaEnterpriseProvider(CONFIG.recaptchaSiteKey), isTokenAutoRefreshEnabled: true });
  svc = { app, auth, authApi: auth.getAuth(app), ai };
  return svc;
}
// Đăng nhập: signInWithPopup(GoogleAuthProvider, setCustomParameters({ login_hint })) → nếu SHA-256(email) !== CONFIG.ownerEmailSha256
// hoặc !emailVerified → signOut + báo "Tài khoản không được phép". Theo dõi onAuthStateChanged và làm tương tự.
// Chỉ xin scope mặc định (email, profile). KHÔNG xin Drive hay scope nào khác.
```

```js
// js/ai/client.js (gợi ý)
const ai = svc.ai.getAI(svc.app, { backend: new svc.ai.AgentPlatformBackend('global') });
const model = svc.ai.getGenerativeModel(ai, {
  model: modelId,
  systemInstruction,                       // chuỗi hệ thống + ngữ cảnh (mục 6)
  generationConfig: { maxOutputTokens, ...(level ? { thinkingConfig: { thinkingLevel: level } } : {}) }, // KHÔNG temperature/topP/topK
});
const res = await model.generateContentStream({ contents });   // contents = [{role:'user'|'model', parts:[{text}|{inlineData:{mimeType,data}}]}]
for await (const chunk of res.stream) onDelta(chunk.text());
```

Tạo `model` **mới cho mỗi lượt hỏi** (vì `systemInstruction` đổi theo ngữ cảnh), tự giữ lịch sử `contents`. Nút **Dừng**: nếu SDK nhận `signal` thì dùng, nếu không thì thoát vòng `for await` và bỏ phần còn lại.

## 4. Danh mục model (`js/ai/models.js`)

Ghi chú đầu file: `asOf: '2026-11-29'`, nguồn https://firebase.google.com/docs/ai-logic/models. Mỗi model có: `id`, `label`, `group`, `kind` (`chat` | `image`), `needsBlaze`, `note`, `deprecated?`.

**Nhóm "Chat đa phương thức" (nhận chữ, ảnh, PDF, âm thanh, video; tối đa 1.048.576 token vào; 65.536 token ra khi stream):**

| id | Nhãn gợi ý | Ghi chú |
|---|---|---|
| `gemini-4-carbon` | Gemini 4 Carbon | Suy luận mạnh nhất. Cần Blaze |
| `gemini-4-neon` | Gemini 4 Neon | Gần Carbon, nhanh hơn. Cần Blaze |
| `gemini-4-argon` | Gemini 4 Argon | Cần Blaze |
| `gemini-4-hydrogen` | Gemini 4 Hydrogen | **Mặc định**: nhanh, thông minh, tiết kiệm |
| `gemini-3.8-flash` | Gemini 3.8 Flash | Hiệu năng cao, chi phí thấp |
| `gemini-3.5-flash-lite` | Gemini 3.5 Flash-Lite | Rẻ, rất nhanh |

**Nhóm "Cũ" (thu gọn mặc định, kèm cảnh báo):** `gemini-3.7-flash` (Agent Platform dừng **28/01/2027**), `gemini-3.5-flash` (đã có bản thay thế `gemini-3.8-flash`), `gemini-3.1-flash-lite` (thay bằng `gemini-3.5-flash-lite`), `gemini-3.1-pro-preview` (bản xem trước, thay bằng `gemini-4-hydrogen`).

**Nhóm "Tạo / sửa ảnh" (Nano Banana, chỉ làm ở bước tùy chọn, mục 9):** `gemini-nano-banana-2.1`, `gemini-3.1-flash-image`, `gemini-3.1-flash-lite-image`, `gemini-3-pro-image`. Tất cả cần Blaze; tối đa 14 ảnh đầu vào. Gọi với `responseModalities` gồm `TEXT` và `IMAGE`, hiển thị phần `inlineData` ảnh trong khung chat.

**KHÔNG đưa vào (đã dừng hoặc không phù hợp):** `gemini-3.6-flash` (dừng 19/11/2026 trên Agent Platform), mọi `gemini-2.x` và `1.x`, `imagen-*`, các model Live API (bị chặn bởi chế độ Authenticated-users), TTS (không cần cho đọc sách).

**Dự phòng tự động:** khi gặp lỗi 429, 500 hoặc 503, thử lần lượt model đang chọn → `gemini-4-hydrogen` → `gemini-3.8-flash` → `gemini-3.5-flash-lite` (bỏ trùng, bỏ model đang lỗi) và báo rõ trên màn hình "Đã chuyển sang …". Lỗi 404 (model đã dừng) thì báo tên model và gợi ý chọn model khác, **không** tự thử lại.

**Thêm model ID tùy chỉnh:** trong popover có ô "Thêm model ID" (lưu localStorage) để tôi dùng model mới ra mà không phải sửa mã. Ghi trong `SETUP_AI.md` rằng danh mục này nên được rà lại định kỳ.

## 5. Giao diện tab AI

### 5.1 Topbar
- Trái: `LABMANA ▾` như hiện tại.
- **Phải, sát lề:** nút chữ `AI` dạng viên thuốc (viền `--line-strong`, chữ xanh, cao ≥ 44px). Nếu đang đọc sách, dòng vị trí `Bài 3 · Câu 5/15` hiển thị nhỏ màu xám bên trái nút `AI`, **ẩn khi màn hình < 420px**.
- Khi vào tab AI: nút `AI` đổi thành **`‹ Quay về`** (mũi tên vẽ bằng CSS, không icon). Bấm là về lại đúng hash đang đọc trước đó. Phím `Esc` hoặc nút Back của trình duyệt cũng quay về.
- Định tuyến: hash `#ai` cho tab AI. Hash đọc sách (`#b3-c5`, …) giữ nguyên và được lưu lại để "Quay về".

### 5.2 Chưa đăng nhập
Giữa màn hình: tiêu đề "Hỏi AI", một dòng mô tả ("Trợ lý ôn thi vấn đáp, biết bạn đang đọc câu nào"), nút lớn **"Đăng nhập bằng Google"**. Có dòng nhỏ "Chỉ tài khoản chủ mới dùng được". Lỗi hiển thị bằng chữ đỏ nhạt (`--err-soft`). Nếu `config.js` còn giá trị mẫu, hiện hướng dẫn "Chưa cấu hình, xem SETUP_AI.md" thay vì nút.

### 5.3 Đã đăng nhập (khung chat)
- Danh sách tin nhắn: tin của tôi nằm bong bóng xanh nhạt `--accent-soft` bên phải; trả lời của AI không bong bóng, chữ đầy chiều ngang, hiển thị **Markdown + KaTeX bằng đúng `renderMd` của trang** (xem mục 7), cập nhật dần khi stream.
- Trạng thái rỗng: "Hỏi AI" + gợi ý 3 câu bấm nhanh: "Giải thích câu này dễ hiểu hơn", "Ra 3 câu hỏi phụ giảng viên có thể hỏi thêm", "Tóm tắt thành 5 ý để nhớ".
- **Thanh nhập ở đáy** (giống `.ai-dock/.ai-bar` của LabMana): hộp bo tròn chứa `textarea` tự giãn tối đa ~140px, hàng dưới gồm: nút **`+`** đính kèm (ảnh, PDF, âm thanh, video; có cả chụp ảnh trực tiếp trên điện thoại), chip **tên model** (mở popover), nút **Gửi** (thành **Dừng** khi đang stream). `Enter` gửi, `Shift+Enter` xuống dòng.
- **Hàng chip ngữ cảnh** ngay trên ô nhập: mỗi mục ngữ cảnh là một chip có nút `×`, ví dụ `Bài 3 · Câu 5`, `Cả Bài 2`, `Đoạn bôi đen`. Chạm vào chip để chọn phần nào gửi kèm (Câu hỏi / Trả lời nhanh / Giải thích). Một chấm xanh ở chip model báo đang chèn ngữ cảnh.
- Nút **"Cuộc trò chuyện mới"** nhỏ ở góc trên của khung chat. Lịch sử lưu **chỉ phần chữ** (không lưu tệp đính kèm) tối đa 50 tin trong localStorage; có nút xóa lịch sử.
- Sao chép nhanh trên mỗi câu trả lời của AI (nút chữ "Sao chép").

### 5.4 Popover model và tinh chỉnh (mở bằng chip model)
Giống `renderPop` của LabMana, theo thứ tự:
1. Danh sách model theo nhóm (mục 4), model đang dùng có dấu ✓. Model cần Blaze có nhãn nhỏ "Blaze". Model cũ nằm trong mục thu gọn "Cũ".
2. Công tắc **"Chèn ngữ cảnh"** (mặc định bật). Khi tắt, ghi chú: "AI chỉ trả lời như trợ lý hóa học chung".
3. **Tinh chỉnh sâu** (thu gọn): *Mức suy luận* (Tự động / Thấp / Vừa / Cao, mặc định Tự động = không gửi `thinkingConfig`), *Độ dài trả lời tối đa* (4096 / 8192 / 16384 / 32768, mặc định 8192), *Số lượt nhớ* (1 / 3 / 5 / 10, mặc định 5).
4. Ô "Thêm model ID".

**Không có thanh `temperature`.**

## 6. Chèn ngữ cảnh từ sách (`js/ai/context.js`)

Dữ liệu lấy từ `window.BOOK` (không đọc lại DOM). Mỗi mục ngữ cảnh là một object `{ id, label, text, chars }`.

**Cách chọn, theo thứ tự tiện dụng:**

1. **Tự động:** khi bấm `AI` từ màn đọc câu hỏi, tự thêm chip của **câu đang xem**, gồm câu hỏi + trả lời nhanh + giải thích. Nếu đang ở trang Tổng quan bài thì gắn chip "Tổng quan Bài N".
2. **Chọn bằng mục lục:** trong tab AI, chạm logo `LABMANA ▾` mở **đúng bảng mục lục hiện có nhưng ở chế độ chọn**: mỗi câu có ô tick, mỗi Bài có ô "chọn cả bài", đầu bảng có "Cả cuốn sách" và nút **Xong**. Bấm một câu là tick/bỏ tick, bảng **không đóng** cho tới khi bấm Xong hoặc Esc. Ô tìm kiếm vẫn dùng được. Hiển thị tổng ước lượng ở chân bảng, ví dụ `7 mục · khoảng 18 nghìn token`.
3. **Bôi đen để hỏi:** khi đọc sách, nếu người dùng bôi đen chữ trong vùng nội dung thì hiện nút nổi nhỏ **"Hỏi AI"** gần vùng bôi; bấm thì mở tab AI kèm chip `Đoạn bôi đen` chứa nguyên văn đoạn đó (kèm vị trí `Bài 3 · Câu 5`). Dùng `selectionchange` + `getSelection()`, không bắt trên thiết bị chạm nếu gây xung đột với menu chọn chữ của hệ điều hành (ưu tiên đặt nút ở cạnh dưới màn hình).

**Ước lượng token:** `Math.ceil(ký_tự / 3)` (tiếng Việt kèm công thức tốn token hơn tiếng Anh). Cả cuốn sách khoảng 280 nghìn ký tự, tức khoảng 90 đến 130 nghìn token, **nằm trọn trong cửa sổ 1 triệu token**; hiển thị cảnh báo vàng khi vượt khoảng 600 nghìn token và chặn gửi khi vượt khoảng 900 nghìn.

**Cách đưa ngữ cảnh vào lời gọi:** đặt trong `systemInstruction`, sau lời dẫn hệ thống:

```
Bạn là trợ lý ôn thi vấn đáp học phần Thí nghiệm Hóa học Vô cơ cho sinh viên Việt Nam.
Trả lời bằng tiếng Việt, bám sát NGỮ CẢNH SÁCH bên dưới. Nếu câu hỏi nằm ngoài ngữ cảnh, nói rõ rồi trả lời bằng kiến thức hóa học chung.
Cấu trúc ưu tiên: câu trả lời thực chiến 30–45 giây trước (hiện tượng, phương trình), phần bản chất chỉ khi được hỏi.
Công thức viết bằng LaTeX trong $...$ (nội dòng) hoặc $$...$$ (khối). Ký hiệu hóa học dùng \text{}, ví dụ $\text{H}_2\text{SO}_4$. KHÔNG dùng \ce.
Nếu liên quan acid/kiềm đặc, chất oxy hóa mạnh, phản ứng tỏa nhiệt hoặc khí độc, đặt CẢNH BÁO AN TOÀN ở dòng đầu.
Không bịa số liệu; không chắc thì nói không chắc.

=== NGỮ CẢNH SÁCH ===
[Bài 3 · Câu 5 · TN1d]
Câu hỏi: …
Trả lời nhanh: …
Giải thích: …
```

Giữ nguyên LaTeX trong ngữ cảnh (không chuyển sang chữ thường). Mỗi mục có tiêu đề rõ như trên để AI trích dẫn được.

## 7. Dùng lại bộ render của trang

Dùng lại `renderMd` / `renderInline` trong `js/render.js` (bảo vệ công thức trước khi chạy marked, rồi KaTeX `throwOnError:false, strict:'ignore'`). Với văn bản đang **stream**:
- Chỉ render lại phần tin nhắn đang nhận, mỗi `requestAnimationFrame` một lần (giới hạn tần suất), không render lại cả danh sách.
- Công thức dang dở (chưa đóng `$` hoặc `$$`) phải hiển thị tạm dạng chữ thô, không làm vỡ giao diện hay ném lỗi.
- Câu trả lời của AI là **nội dung không tin cậy**: cho marked **chuyển HTML thô thành văn bản** (hoặc làm sạch bằng whitelist thẻ `p, ul, ol, li, strong, em, code, pre, table…`) trước khi chèn vào DOM. Không dùng `innerHTML` với chuỗi chưa qua bước này.

## 8. File `SETUP_AI.md` (Copilot viết cho tôi, tiếng Việt, từng bước, có đường dẫn console)

Tôi sẽ tự thao tác trên console, vì Copilot không làm hộ được. Nội dung bắt buộc:

1. **Tạo dự án Firebase riêng**, ví dụ `labmana-ai`, chỉ phục vụ đăng nhập + AI (không Firestore, không Storage, không Hosting). Đăng ký Web app, dán `firebaseConfig` vào `js/ai/config.js`.
2. **Nâng lên Blaze** và gắn tài khoản thanh toán (bắt buộc cho Agent Platform Gemini API và cho Gemini 4 Neon/Argon/Carbon). Ghi chú: từ 16/11/2026 cách áp dụng **credit dùng thử $300** cho Agent Platform có thay đổi, nên xem lại mục FAQ trước khi tính trên credit.
3. **Authentication:** bật **chỉ nhà cung cấp Google**; thêm `localhost` và `<tên-tôi>.github.io` vào *Authorized domains*. Đăng nhập một lần bằng Gmail của tôi, rồi **tắt đăng ký tài khoản mới** (mục 2).
4. **AI Logic:** *AI Services → AI Logic → Get started* → chọn **Agent Platform Gemini API** (không chọn Gemini Developer API). Vào tab *Settings* → bật **Enforce authenticated-users mode**.
5. **App Check:** tạo khóa reCAPTCHA Enterprise loại *Website* (tên miền `<tên-tôi>.github.io`, **không thêm `localhost`**), đăng ký Web app trong *App Check → Apps* với nhà cung cấp reCAPTCHA Enterprise, dán site key vào `config.js`; xác nhận AI Logic đang ở trạng thái **Enforced**. Chạy local: mở trang ở `localhost`, copy *debug token* trong console trình duyệt và đăng ký ở *Manage debug tokens*. Không commit debug token.
6. **Giới hạn chi phí:** đặt hạn mức theo người dùng ở mức thấp (ví dụ 10 đến 20 yêu cầu mỗi phút) nếu console cho phép; đặt **ngân sách và cảnh báo** trong Google Cloud Billing.
7. Lệnh tạo `ownerEmailSha256` (mục 2) và chỗ dán vào `config.js`.
8. Danh sách "không bao giờ làm": không commit service account, không dùng API key Vertex/Gemini trong trình duyệt, không bật đăng ký công khai, không gỡ App Check.
9. Cách kiểm tra bảo mật (mục 10) và cách thay model khi Google dừng model.

## 9. Thứ tự thực hiện (xong mỗi bước cho tôi xem)

1. **Khung:** nút `AI` / `‹ Quay về` trên topbar, hash `#ai`, màn hình tab AI rỗng, quay về đúng vị trí đọc. (Chưa gọi Firebase.)
2. **Đăng nhập:** `config.js` mẫu, `auth.js`, màn "Đăng nhập bằng Google", kiểm tra chủ, đăng xuất.
3. **Gọi model:** `models.js`, `client.js`, chat stream văn bản, popover chọn model + tinh chỉnh, dự phòng + ánh xạ lỗi (`401` chưa đăng nhập, `403` App Check hoặc quyền, `429` hết hạn mức, `404` model đã dừng, `400` tham số sai).
4. **Ngữ cảnh:** `context.js`, chip tự động, mục lục ở chế độ chọn, nút "Hỏi AI" khi bôi đen.
5. **Đính kèm đa phương thức:** ảnh (thu nhỏ về tối đa 1600px, JPEG chất lượng 0.85 trước khi gửi), PDF, âm thanh, video; dán ảnh từ clipboard; tổng yêu cầu **≤ 20 MB** (chặn và báo nếu vượt), ảnh ≤ 7 MB mỗi tệp sau mã hóa.
6. **Tùy chọn:** nhóm "Tạo / sửa ảnh" (Nano Banana); chỉ làm khi tôi yêu cầu.
7. `SETUP_AI.md` và nghiệm thu (mục 10).

## 10. Nghiệm thu (Copilot tự chạy và báo kết quả)

**Chức năng**
1. Nút `AI` ở góc phải, sát lề; ở tab AI đổi thành `‹ Quay về`, bấm về đúng câu đang đọc; Back của trình duyệt cũng đúng.
2. Chưa đăng nhập thì chỉ thấy nút đăng nhập; đăng nhập đúng Gmail chủ thì chat được ngay.
3. Đăng nhập Gmail **khác** bị đăng xuất tức thì và báo lỗi.
4. Chat stream mượt, công thức hiển thị đúng, Dừng hoạt động, "Cuộc trò chuyện mới" xóa ngữ cảnh hội thoại nhưng giữ chip ngữ cảnh.
5. Vào AI từ Bài 3 Câu 5 thì có chip `Bài 3 · Câu 5`; chọn thêm 2 câu và một Bài qua mục lục; đếm token đổi theo; gửi và AI trả lời dựa trên các mục đã chọn.
6. Bôi đen một đoạn khi đọc → "Hỏi AI" → chip `Đoạn bôi đen` đúng nguyên văn.
7. Đính kèm một ảnh và một PDF và hỏi về chúng; vượt 20 MB bị chặn có thông báo.
8. Mô phỏng lỗi 429 thì tự chuyển model dự phòng và báo; mô phỏng 404 thì báo model đã dừng, không lặp.

**Kỹ thuật**
9. Tìm trong toàn bộ mã: **không** có `temperature`, `topP`, `topK`, `presencePenalty`, `frequencyPenalty`, `candidateCount`, `MINIMAL`, `VertexAIBackend`.
10. Tìm trong repo: không có API key Vertex/Gemini, service account, token, email chủ ở dạng chữ thường (chỉ có hash).
11. Trang đọc sách vẫn chạy khi **chưa** cấu hình Firebase (nút AI hiện hướng dẫn, không lỗi console); Firebase chỉ được tải sau khi bấm `AI`.
12. Mọi URL CDN đều ghim phiên bản và trả 200; không `latest`.
13. Màn 360px: thanh nhập, popover, bảng mục lục chế độ chọn đều dùng được bằng một tay; không cuộn ngang toàn trang; phần tử bấm ≥ 44px.

**Bảo mật (tôi tự kiểm tra thủ công sau khi cấu hình console; Copilot ghi các bước này vào `SETUP_AI.md`)**
14. Đăng nhập bằng một Gmail lạ khi đã tắt đăng ký → không tạo được tài khoản.
15. Gọi thử AI Logic từ một trang/tên miền khác → bị App Check từ chối.
16. Chưa đăng nhập → lời gọi AI bị `401`.
