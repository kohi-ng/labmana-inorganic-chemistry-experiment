# PROMPT CHO GITHUB COPILOT (VS Code — Agent mode)

> **Cách dùng:** (1) Tạo thư mục dự án, ví dụ `vandap-hoa-vo-co/`. (2) Chép file `content.js` vào `vandap-hoa-vo-co/data/content.js`. (3) Mở thư mục bằng VS Code, mở Copilot Chat → chọn **Agent** → dán toàn bộ phần bên dưới đường kẻ.

---

## 1. Mục tiêu

Dựng một **trang web tĩnh** (HTML + CSS + JavaScript thuần, **không build, không backend, không framework**) để **đọc sách** "Cẩm nang thực chiến và bản chất chuyên sâu: Vấn đáp thí nghiệm Hóa học vô cơ".

Yêu cầu cốt lõi:

1. **Mục lục = logo `LABMANA` trên đầu trang.** Bấm logo mở bảng mục lục, nhảy nhanh tới từng bài, từng câu hỏi.
2. **Chia nhỏ:** theo **bài** (8 bài) → theo **câu hỏi** (mỗi màn hình chỉ hiện **một** câu).
3. **Giấu phần giải thích:** mỗi câu có 2 tab — **"Trả lời nhanh"** (mặc định) và **"Giải thích"** (phần bản chất chuyên sâu, ẩn cho tới khi bấm).
4. **Giao diện đơn giản, sáng, tối giản** theo phong cách LabMana nhánh `Simple-Version` (https://github.com/kohi-ng/LabMana/tree/Simple-Version): nền trắng, đường kẻ mảnh, một màu nhấn xanh, chữ thay cho icon, mobile-first. Đặc tả thiết kế đã chép ở mục 5, **không cần truy cập GitHub**.
5. **Không** dùng bất kỳ khung/giao diện/thương hiệu Gemini Notebook nào.

## 2. Dữ liệu đầu vào

File `data/content.js` đã có sẵn, khai báo `window.BOOK` (nạp bằng `<script src="data/content.js">` để mở thẳng `index.html` bằng `file://` vẫn chạy, **không dùng `fetch`**). **Không sửa nội dung** trong file này.

```js
window.BOOK = {
  title: "CẨM NANG THỰC CHIẾN VÀ BẢN CHẤT CHUYÊN SÂU: VẤN ĐÁP THÍ NGHIỆM HÓA HỌC VÔ CƠ",
  intro_md: "…markdown giới thiệu sách…",
  meta: { lessons: 8, questions: 108, source: "…" },
  lessons: [
    {
      id: 1,                         // số bài
      title: "Phân nhóm IIA và IIIA",
      intro_md: "…đoạn tổng quan của bài…",
      questions: [
        {
          no: 1,                     // số câu trong bài
          tag: "TN1",                // "TN1", "TN3b", "Lý thuyết", hoặc "" (không có)
          question: "…tiêu đề câu hỏi (có LaTeX)…",
          quick_md: "…⚡ Trả lời thực chiến…",
          deep_md: "…🔬 Bản chất & giải thích chuyên sâu…"
        }
      ]
    }
  ]
};
```

Số liệu thực: **8 bài, 108 câu** (Bài 1: 13, Bài 2: 16, Bài 3: 15, Bài 4: 14, Bài 5: 12, Bài 6: 10, Bài 7: 14, Bài 8: 14). Luôn **tính số lượng từ dữ liệu**, đừng gán cứng.

**Định dạng chuỗi `*_md`** (Markdown rút gọn): `**đậm**`, `*nghiêng*`, danh sách `-` và `1.` lồng nhau bằng thụt 2 dấu cách, đoạn văn thường; công thức LaTeX dạng `$inline$` và `$$khối$$` (có thể nằm trong mục danh sách, đã thụt vào đúng cấp). `question` là chuỗi một dòng, có thể chứa `$…$`. Toàn bộ **2.441 công thức** đã được kiểm tra: đều render được bằng KaTeX.

## 3. Công nghệ & ràng buộc

- HTML/CSS/JS thuần, ES2020, **không bundler, không npm**. Chạy được bằng Live Server, bằng mở file trực tiếp, và deploy được lên GitHub Pages.
- Thư viện qua CDN, **ghim đúng phiên bản** (jsDelivr):
  - KaTeX `0.16.11`: `katex.min.css` + `katex.min.js` (dùng `katex.renderToString`, không cần auto-render, không cần mhchem).
  - marked `12.0.2`: `https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js`.
  - Font Inter (Google Fonts, weight 400/500/600/700/800), có fallback `-apple-system, "Segoe UI", Roboto, sans-serif`.
- Không dùng localStorage cho nội dung; chỉ dùng cho **vị trí đọc + tab đang chọn**, bọc `try/catch`.
- Mã gọn, có chú thích tiếng Việt ngắn ở các hàm chính.

### Cấu trúc thư mục

```
vandap-hoa-vo-co/
├─ index.html
├─ css/style.css
├─ js/render.js      # Markdown + KaTeX → HTML (mục 6)
├─ js/app.js         # trạng thái, định tuyến, mục lục, dựng giao diện
├─ data/content.js   # ĐÃ CÓ, không sửa
└─ README.md         # cách chạy + deploy GitHub Pages (ngắn)
```

## 4. Hành vi & bố cục

### 4.1 Thanh trên cùng (topbar, cố định)
- Bên trái: nút **`LABMANA`** (chữ in đậm 800, giãn chữ `.06em`, màu đen) kèm mũi tên `▾` (vẽ bằng CSS border, **không icon**). Đây là nút mở/đóng **Mục lục**. Có `aria-expanded`, `aria-controls`.
- Bên phải: dòng nhỏ màu xám hiện vị trí hiện tại, ví dụ `Bài 3 · Câu 5/15`.
- Không có thanh điều hướng dưới (bottom-nav) ngoài thanh **Câu trước / Câu sau** ở mục 4.5.

### 4.2 Mục lục (bảng xổ xuống từ logo)
Mô phỏng "Menu Tiến trình" của LabMana: bảng cố định ngay dưới topbar, rộng tối đa 760px, cuộn được, có lớp nền mờ phía sau; bấm nền mờ hoặc `Esc` để đóng; chọn một mục thì nhảy tới và tự đóng.
- Đầu bảng: ô tìm kiếm **"Tìm câu hỏi…"** (lọc tức thì theo văn bản thuần của tiêu đề; khi tìm thì mở rộng mọi bài có kết quả; bỏ dấu `\`, `{}`, `_`, `^`, `$`, `\text` để người dùng gõ `KMnO4` vẫn tìm ra `KMnO_4`).
- Mục đầu: **"Giới thiệu"** (trang chủ).
- Mỗi **Bài** là một dòng tiêu đề (bấm để vào trang Tổng quan của bài) kèm số câu bên phải, dạng accordion: chỉ **bài hiện tại** mở sẵn, bài khác thu gọn.
- Dưới mỗi bài: danh sách câu, mỗi dòng gồm nhãn `3.5` (đậm) + tiêu đề câu (render KaTeX, tối đa 2 dòng, `line-clamp`). Mục đang đọc tô màu nhấn.
- Cuộn tới mục đang đọc khi mở bảng.

### 4.3 Vùng đọc (mỗi lần chỉ một màn hình)
1. **Trang chủ** (`#`): `title` làm `h2`, `intro_md`, rồi danh sách 8 bài (nút chữ, kèm số câu) để vào nhanh.
2. **Một bài** gồm:
   - Hàng **tab bài** cuộn ngang (`Bài 1 … Bài 8`), tab đang chọn có gạch chân xanh (kiểu `.tabs/.tab-btn`).
   - Tiêu đề bài (`h2`) + thanh tiến độ mảnh `.bar` (vị trí câu / tổng số câu).
   - **Dải số câu** (`toc-strip`): các nút `Tổng quan`, `1`, `2`, … `n` (kiểu `.toc-pip`), nút đang chọn đậm + gạch chân xanh; nút đã xem có màu xanh lá nhạt. Bấm là chuyển câu ngay.
3. **Trang Tổng quan bài** (pip đầu tiên): hiển thị `lesson.intro_md`.
4. **Một câu hỏi:**
   - Dòng meta: `Câu 5` (xanh, đậm) · `TN1` (xám, nếu có `tag`).
   - Tiêu đề câu: `question` (render KaTeX), cỡ ~1.0625rem, đậm 600.
   - **Hai tab dạng gạch chân** ngay dưới tiêu đề: **`Trả lời nhanh`** | **`Giải thích`**. Mặc định là *Trả lời nhanh*. Phần của tab kia phải **ẩn thật sự** (thuộc tính `hidden`), không chỉ làm mờ.
   - Nhớ tab người dùng chọn lần cuối khi chuyển câu (nếu đang xem *Giải thích* thì câu kế tiếp cũng mở *Giải thích*), lưu vào localStorage.
   - Nội dung tab render từ `quick_md` / `deep_md`.

### 4.4 Định tuyến bằng hash (chỉ dạng `#tên`, không dùng `#/đường/dẫn`)
- `#` hoặc rỗng → Giới thiệu.
- `#b3` → Tổng quan Bài 3.
- `#b3-c5` → Bài 3, Câu 5.
- Nghe `hashchange`; hash sai thì về trang chủ. Mỗi lần đổi câu: cuộn lên đầu vùng đọc, cập nhật `document.title` thành `Bài 3 · Câu 5 – LABMANA`.
- Mở lại trang thì quay về **vị trí đọc gần nhất** (lưu ở localStorage) nếu URL không có hash.

### 4.5 Thanh Câu trước / Câu sau
- Thanh cố định dưới đáy, 2 nút chữ lớn, cao ≥ 48px: `‹ Câu trước` và `Câu sau ›` (chữ, không icon). Tính cả `env(safe-area-inset-bottom)`.
- Đi tuần tự xuyên bài: Câu cuối của bài → Tổng quan bài kế; Câu đầu → Tổng quan bài; ở hai đầu sách thì nút bị vô hiệu.
- Phím tắt: `←` / `→` chuyển câu, `Esc` đóng mục lục, `t` đổi tab Nhanh/Giải thích. Không bắt phím khi đang gõ trong ô tìm kiếm.

## 5. Đặc tả giao diện (lấy từ LabMana Simple-Version)

Phong cách: tối giản kiểu Google, nền trắng, đường kẻ mảnh, **một** màu nhấn xanh, chữ thay icon, bo góc nhỏ, không đổ bóng nặng (chỉ bảng mục lục có bóng). Chỉ giao diện sáng.

```css
:root{
  color-scheme: light;
  --bg:#fff; --surface-2:#f8f9fa; --line:#e8eaed; --line-strong:#dadce0;
  --ink:#202124; --ink-soft:#3c4043; --muted:#5f6368; --muted-2:#80868b;
  --accent:#1a73e8; --accent-ink:#1557b0; --accent-soft:#e8f0fe;
  --ok:#188038; --ok-soft:#e6f4ea; --warn:#b06000; --warn-soft:#fef7e0;
  --r:8px; --r-lg:14px; --top-h:56px; --nav-h:56px;
  --shadow-3:0 8px 28px rgba(60,64,67,.22);
  --ease:cubic-bezier(.22,1,.36,1);
}
body{ margin:0; background:var(--bg); color:var(--ink);
  font:400 16px/1.5 "Inter",-apple-system,"Segoe UI",Roboto,sans-serif;
  padding-top:calc(var(--top-h) + env(safe-area-inset-top));
  padding-bottom:calc(var(--nav-h) + env(safe-area-inset-bottom) + 28px); }
#app{ max-width:760px; margin:0 auto; padding:16px 16px 4px; }
.topbar{ position:fixed; inset:0 0 auto 0; z-index:40; height:calc(var(--top-h) + env(safe-area-inset-top));
  padding:env(safe-area-inset-top) 16px 0; display:flex; align-items:center; justify-content:space-between;
  background:var(--bg); border-bottom:1px solid var(--line); }
.brand-btn{ display:inline-flex; align-items:center; gap:8px; min-height:44px; margin-left:-8px; padding:0 8px;
  border:0; background:none; font:inherit; font-weight:800; font-size:1.125rem; letter-spacing:.06em; color:#000; cursor:pointer; border-radius:var(--r); }
.chev{ width:7px; height:7px; border-right:2px solid currentColor; border-bottom:2px solid currentColor;
  transform:translateY(-2px) rotate(45deg); transition:transform .18s var(--ease); opacity:.7; }
[aria-expanded="true"]>.chev{ transform:translateY(1px) rotate(225deg); }

/* Tab bài (cuộn ngang) */
.tabs{ display:flex; overflow-x:auto; border-bottom:1px solid var(--line); margin:12px -16px 0; padding:0 8px; scrollbar-width:none; }
.tab-btn{ flex:none; position:relative; border:0; background:none; font:inherit; font-size:.9375rem; font-weight:500;
  color:var(--muted); min-height:48px; padding:0 14px; cursor:pointer; }
.tab-btn.active{ color:var(--accent); font-weight:600; }
.tab-btn.active::after{ content:""; position:absolute; left:10px; right:10px; bottom:-1px; height:3px; border-radius:3px 3px 0 0; background:var(--accent); }

/* Dải số câu */
.toc-strip{ display:flex; flex-wrap:wrap; margin:8px -8px 0; }
.toc-pip{ position:relative; border:0; background:none; font:inherit; font-size:.9375rem; font-weight:500; color:var(--muted);
  min-width:48px; min-height:44px; padding:0 8px; cursor:pointer; }
.toc-pip.done{ color:var(--ok); }
.toc-pip.active{ color:var(--accent); font-weight:700; }
.toc-pip.active::after{ content:""; position:absolute; left:8px; right:8px; bottom:4px; height:2px; background:var(--accent); }

/* Câu hỏi */
.step-label{ font-weight:700; color:var(--accent); font-size:.9375rem; }
.step-role{ color:var(--muted); font-size:.875rem; }
.step-h{ font-size:1.0625rem; margin-top:2px; overflow-wrap:anywhere; }
.sopstep{ margin-top:14px; padding-top:18px; border-top:1px solid var(--line); }
.bar{ height:3px; background:var(--line); border-radius:3px; margin-top:10px; overflow:hidden; }
.bar>span{ display:block; height:100%; background:var(--ok); transition:width .2s var(--ease); }

/* Mục lục */
.progress-backdrop{ position:fixed; inset:calc(var(--top-h) + env(safe-area-inset-top)) 0 0; z-index:69; background:rgba(32,33,36,.3); opacity:0; pointer-events:none; transition:opacity .18s var(--ease); }
.progress-backdrop.open{ opacity:1; pointer-events:auto; }
.progress-menu{ position:fixed; z-index:70; top:calc(var(--top-h) + env(safe-area-inset-top)); left:0; right:0; margin:0 auto; max-width:760px;
  max-height:calc(100dvh - var(--top-h) - env(safe-area-inset-top) - 24px); overflow:auto; padding:12px 16px 16px;
  background:var(--bg); border-bottom:1px solid var(--line); box-shadow:var(--shadow-3); }
.pm-section{ padding:10px 0 2px; border-top:1px solid var(--line); margin-top:12px; }
.pm-section-title{ display:flex; width:100%; justify-content:space-between; gap:10px; min-height:40px; padding:0; border:0; background:none;
  font:inherit; font-size:.9375rem; font-weight:600; color:var(--ink); text-align:left; cursor:pointer; }
.pm-step{ display:grid; grid-template-columns:minmax(3em,auto) minmax(0,1fr); gap:6px; align-items:baseline; width:100%; min-height:44px;
  padding:8px 0; border:0; border-top:1px solid var(--line); background:none; font:inherit; font-size:.9375rem; color:var(--muted); text-align:left; cursor:pointer; }
.pm-step.active{ color:var(--accent); font-weight:600; }
```

Bổ sung (Copilot tự viết theo cùng tinh thần):
- **Tab Nhanh/Giải thích:** dùng đúng kiểu `.tab-btn` (chữ + gạch chân xanh), nhưng nhỏ hơn và **không cuộn ngang**; mỗi tab chiếm nửa chiều rộng trên mobile.
- **Nút Câu trước/Câu sau:** `.btn` viền `--line-strong`, chữ xanh `--accent`, bo `--r`, `min-height:48px`, hai nút chia đôi hàng; nút bị vô hiệu `opacity:.45`.
- Danh sách trong nội dung: thụt vừa phải, khoảng cách dòng thoáng (`line-height:1.6`); mục cấp 1 có thể in đậm nhãn như trong dữ liệu.
- Công thức khối `.katex-display`: `overflow-x:auto; overflow-y:hidden; padding:2px 0` để cuộn ngang trên điện thoại, **không để cả trang bị tràn ngang**.
- Hộp "Trả lời nhanh" có thể có vạch trái xanh lá (`border-left:3px solid var(--ok); padding-left:14px`) giống `.result-box` để nổi bật; "Giải thích" dùng vạch trái xanh dương (`--accent`).
- Tôn trọng `prefers-reduced-motion`. Cỡ chạm ≥ 44px. Không icon, không emoji do Copilot tự thêm (các emoji ⚡ 🔬 nếu còn trong dữ liệu thì bỏ khỏi nhãn tab, nhãn tab chỉ là chữ).

## 6. Render nội dung (RẤT QUAN TRỌNG — dễ lỗi)

Markdown parser sẽ phá công thức (`_`, `*`, `\`, `<`), nên **phải bảo vệ công thức trước**:

```js
// js/render.js — gợi ý, Copilot hoàn thiện
export function renderMd(md){
  const store = [];
  // 1) Rút công thức ra, thay bằng token (khối $$ trước, inline $ sau)
  let s = md
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => (store.push({t, display:true}),  `@@M${store.length-1}@@`))
    .replace(/\$([^$\n]+?)\$/g,       (_, t) => (store.push({t, display:false}), `@@M${store.length-1}@@`));
  // 2) Markdown → HTML
  let html = marked.parse(s, { gfm:true, breaks:false });
  // 3) Trả công thức về bằng KaTeX
  html = html.replace(/@@M(\d+)@@/g, (_, i) => {
    const {t, display} = store[+i];
    return katex.renderToString(t.trim(), { displayMode:display, throwOnError:false, strict:'ignore' });
  });
  return html;
}
export const renderInline = (q) => renderMd(q).replace(/^<p>|<\/p>\s*$/g, ''); // cho tiêu đề, mục lục
```

Lưu ý bắt buộc:
- Dùng `strict:'ignore'` và `throwOnError:false` (nhiều công thức có chữ tiếng Việt trong `\text{}`; KaTeX chỉ cảnh báo thiếu font metric, không phải lỗi).
- Nếu `window.katex` hoặc `window.marked` chưa tải được (mất mạng), **vẫn hiện nội dung dạng chữ thô** (không trắng trang) và hiện dòng cảnh báo nhỏ "Không tải được thư viện hiển thị công thức".
- Render **lười**: chỉ render câu đang xem (và tab đang mở), không render cả 108 câu một lúc. Có thể cache kết quả theo `bài-câu-tab`.
- Công thức khối nằm trong mục danh sách phải hiển thị đúng bên dưới mục đó, không phá danh sách.
- Mọi chuỗi chèn vào DOM phải qua hàm render ở trên hoặc `textContent`; tiêu đề tab, nhãn, số câu dùng `textContent`.

## 7. Những điều KHÔNG làm

- Không giữ lại bất kỳ phần tử, class, logo, chữ "Gemini", "Notebook", "Create your own", nút copy link/like/dislike… của Gemini Notebook.
- Không thêm đăng nhập, backend, Firebase, analytics, quảng cáo, hoạt ảnh intro, chế độ tối, đa ngôn ngữ.
- Không thêm tính năng ngoài danh sách (không bookmark, không ghi chú, không xuất PDF).
- Không viết lại, tóm tắt hay "sửa lỗi" nội dung sách.
- Không dùng thư viện UI (Bootstrap, Tailwind…).

## 8. Nghiệm thu (Copilot tự chạy kiểm tra và báo kết quả)

1. Mở `index.html` bằng Live Server **và** bằng `file://`: đều hiện trang chủ, không lỗi console (trừ cảnh báo font metric của KaTeX).
2. Bấm logo `LABMANA`: mục lục mở, liệt kê đúng 8 bài và tổng cộng 108 câu; tìm "KMnO4" ra kết quả; bấm một mục thì nhảy đúng câu và đóng bảng.
3. Duyệt hết 108 câu bằng `Câu sau`: không câu nào trống, không còn chuỗi `@@M…@@`, `$` hay `\text` lộ ra màn hình.
4. Mỗi câu: tab **Trả lời nhanh** hiện sẵn, **Giải thích** ẩn; bấm tab thì đổi; sang câu khác vẫn giữ tab đã chọn.
5. `#b6-c4` mở thẳng Bài 6 Câu 4; tải lại trang vẫn đúng chỗ; hash sai thì về trang chủ.
6. Màn hình 360px: không cuộn ngang toàn trang; công thức dài cuộn ngang trong khung riêng; nút ≥ 44px; thanh Câu trước/sau không che nội dung cuối.
7. Lighthouse (mobile): Accessibility ≥ 90; các nút có tên truy cập được; tab có `role="tablist"/"tab"/"tabpanel"` và `aria-selected`.
8. Viết `README.md` ngắn: cách chạy (Live Server), cách deploy GitHub Pages (Settings → Pages → Deploy from branch → `/ (root)`).

Hãy làm tuần tự: (a) khung HTML + CSS, (b) `render.js`, (c) `app.js` với định tuyến + mục lục, (d) tab Nhanh/Giải thích + thanh Câu trước/sau, (e) kiểm tra mục 8. Sau mỗi bước cho tôi xem kết quả rồi mới sang bước kế.
