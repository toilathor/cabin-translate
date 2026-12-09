# Chính sách quyền riêng tư – YT Dub

Phiên bản: 0.6.0

YT Dub hiển thị phụ đề tiếng Việt và đọc lồng tiếng cho video. Extension không có tài khoản, không có phân tích (analytics) và không có quảng cáo.

## Dữ liệu được xử lý

- **Văn bản phụ đề** của video đang xem. Văn bản này được gửi tới dịch vụ bạn chọn để dịch hoặc đọc:
  - Google Dịch (mặc định, không cần key): `translate.googleapis.com`, `translate.google.com`.
  - Microsoft Azure Speech (chỉ khi bạn chọn và nhập key): `<vùng>.tts.speech.microsoft.com`.
  - Google Cloud Text-to-Speech (chỉ khi bạn chọn và nhập key): `texttospeech.googleapis.com`.
- **Phụ đề gốc của YouTube**: tải từ `youtube.com` để hiển thị.
- **Giọng Piper**: tải mô hình giọng từ `huggingface.co` một lần rồi chạy offline trên máy bạn.
- **Cài đặt** (giọng đọc, vùng, key API, tùy chọn hiển thị): lưu trong `chrome.storage.local` trên máy bạn. Không gửi tới máy chủ của chúng tôi.

Chúng tôi không thu thập, không bán và không chia sẻ dữ liệu cá nhân. Extension không đọc lịch sử duyệt web, cookie hay mật khẩu.

## Quyền của extension

- `storage`: lưu cài đặt và tùy chọn hiển thị.
- `offscreen`: phát âm thanh giọng Piper.
- Quyền truy cập máy chủ: chỉ các dịch vụ liệt kê ở trên.
- Chạy trên mọi trang: cần để hiển thị phụ đề trên trang video bạn mở.

## Lưu ý về key API

Key Azure và Google Cloud được lưu dạng văn bản trong máy bạn và chỉ gửi tới chính dịch vụ tương ứng. Hãy dùng key có giới hạn chi tiêu.

## Liên hệ

Gửi câu hỏi qua trang GitHub của dự án: https://github.com/toilathor/cabin-translate/issues
