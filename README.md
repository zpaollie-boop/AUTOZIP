# ZIPAUTO CRM Scraper Pro v3.0

Extension Chrome MV3 gọn nhẹ, không thư viện ngoài (100% Vanilla JS + CSS), hỗ trợ tự động cào dữ liệu CRM và đẩy lên Google Sheets API v4 / CSV / JSON / Clipboard.

## Điểm mới ở v3.0
1. **UX/UI nâng cấp**: Popup gọn đẹp (tìm nhanh module, Brand động, badge Output, hỗ trợ Light/Dark mode) và HUD nổi trong trang có thể kéo thả & thu gọn.
2. **Gọn nhẹ & tương thích ngược 100%**: Tổ chức đúng chuẩn cấu trúc thư mục MV3 (`shared/`, `background/`, `content/core/`, `content/modules/`, `popup/`, `options/`), không phụ thuộc thư viện ngoài.
3. **Settings Studio toàn diện (`options/options.html`)**:
   - **Domain & Brand**: Thêm/sửa/xóa Brand, Report Host, Admin Host, Custom Domain + cấp quyền tự động (`chrome.permissions.request` & `chrome.scripting.registerContentScripts`).
   - **Flows & Steps**: Thêm/sửa/xóa/nhân bản/sắp xếp Module & Flow, chỉnh URL/Path/Query Params (`{date_range}`, `{date_from}`, `{date_to}`, `{brand}`) và từng bước chi tiết (`wait`, `click`, `fill_input`, `select_brand`, `fill_date`, `submit`, `pause_user`, `extract_table`, `extract_selector`, `navigate`).
   - **Input & Xử lý Data**: Chọn nguồn Input (`date_range`, `single_date`, `uid_list`, `static_list`) và quy tắc Transform (lọc dòng, thay thế chuỗi, ép `=DATE()`, giữ text, chọn/sắp xếp cột).
   - **Output & File Sheets**: Thêm/sửa/xóa nhiều File Google Sheets và định tuyến Output cho từng module (`Google Sheets APPEND/OVERWRITE`, `CSV`, `JSON`, `Clipboard`).
   - **Sao lưu / Khôi phục**: Xuất & nhập toàn bộ cấu hình qua file JSON.

## Hướng dẫn Cài đặt
Cấp quyền Tools mới, tạm giữ tools cũ để backup

1. Giải nén file ZIP => Load Extension mới => Copy ID EX
2. Cấp quyền Oauth
https://console.cloud.google.com/apis/credentials
Tạo Credential mới + Paste ID EX + Copy ID Client
3. Mở manifest trong tools mới paste ID Client vào.
4. Reload Ex
5. Mở cài đặt tools load Config
6. Update url BO tổng nếu cần
