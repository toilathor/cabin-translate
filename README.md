<p align="center">
  <img src="docs/images/logo.svg" alt="Logo YT Dub" width="420">
</p>

# YT Dub – Phụ đề và lồng tiếng tiếng Việt cho YouTube

**YT Dub** là extension Chrome (Manifest V3) hiển thị **phụ đề tiếng Việt** và **đọc lồng tiếng tiếng Việt** cho video trên **YouTube** và nhiều trang web khác. Extension dùng để xem video nước ngoài có phụ đề gốc mà không cần chuyển sang công cụ khác.

> Dự án dùng cá nhân. Chưa có trên Chrome Web Store.

![Cách YT Dub hoạt động](docs/images/flow.svg)

## Tính năng

- **Phụ đề tiếng Việt cho YouTube**: dịch phụ đề gốc của video sang tiếng Việt, hiển thị song ngữ hoặc chỉ tiếng Việt.
- **Lồng tiếng tiếng Việt (text-to-speech)** với nhiều lựa chọn giọng đọc:
  - Google Dịch: miễn phí, không cần key.
  - Microsoft Azure Speech: cần key của bạn.
  - Google Cloud Text-to-Speech: cần key của bạn.
  - Piper: giọng chạy offline bằng WebAssembly, không gửi dữ liệu ra ngoài khi đọc.
  - Giọng có sẵn của trình duyệt/máy.
- **Phím tắt** khi xem video:
  - `Alt+V`: bật/tắt phụ đề. `Alt+D`: bật/tắt lồng tiếng.
  - `Alt+B`: chuyển song ngữ / chỉ tiếng Việt. `Alt+P`: đổi vị trí phụ đề (trên/dưới).
  - `Alt+=` và `Alt+-`: tăng/giảm cỡ chữ phụ đề.
  - `Alt+S`: mở trang cài đặt giọng đọc.
- **Trang cài đặt** để chọn giọng, nhập key và nghe thử.
- **Trên mọi trang web**: phụ đề và lồng tiếng hoạt động trên các trang có video, không chỉ YouTube.

![Bảng phím tắt](docs/images/shortcuts.svg)

## Cài đặt (chạy từ mã nguồn)

Yêu cầu: Node.js và npm (dự án dùng TypeScript 7 và Vite 8, nên nên dùng phiên bản Node mới).

```bash
git clone https://github.com/toilathor/cabin-translate.git
cd cabin-translate
npm install
npm run build
```

Sau khi build xong, thư mục `dist/` chứa extension:

1. Mở `chrome://extensions` trên Chrome hoặc Edge.
2. Bật **Chế độ nhà phát triển** (Developer mode).
3. Chọn **Tải tiện ích đã giải nén** (Load unpacked) và chọn thư mục `dist/`.

Chạy kiểm thử:

```bash
npm test
```

## Cách dùng

1. Mở một video trên YouTube và bật phụ đề gốc.
2. Mở popup của YT Dub trên thanh công cụ để chọn tùy chọn hiển thị.
3. Nhấn `Alt+S` hoặc mở trang cài đặt để chọn giọng đọc. Nếu dùng Azure hoặc Google Cloud, nhập key và nhấn "Nghe thử".

## Quyền và quyền riêng tư

- Quyền `storage` để lưu cài đặt trên máy bạn. Quyền `offscreen` để phát âm thanh giọng Piper.
- Văn bản phụ đề được gửi tới dịch vụ bạn chọn (Google Dịch, Azure hoặc Google Cloud). Extension không có analytics.
- Key API được lưu trong `chrome.storage.local` trên máy bạn và chỉ gửi tới đúng dịch vụ tương ứng.

Chi tiết: [PRIVACY.md](PRIVACY.md).

## Cấu trúc dự án

| Thư mục | Nội dung |
|---|---|
| `src/bg/` | Service worker: gọi dịch và TTS |
| `src/content/` | Script chạy trên trang web |
| `src/subtitles/` | Hiển thị phụ đề và lồng tiếng |
| `src/captions/` | Đọc phụ đề gốc của YouTube |
| `src/options/`, `src/popup/` | Trang cài đặt và popup |
| `src/offscreen/` | Chạy giọng Piper bằng WebAssembly |
| `public/` | `manifest.json`, `bridge.js` và icon |
| `tests/` | Kiểm thử bằng Vitest |

## Từ khóa

phụ đề tiếng Việt YouTube · lồng tiếng tiếng Việt · dịch phụ đề YouTube · text to speech tiếng Việt · extension Chrome phụ đề · đọc phụ đề YouTube · Piper tiếng Việt · Azure TTS tiếng Việt
