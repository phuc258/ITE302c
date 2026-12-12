# ITE302c · Góc ôn tập

Trang học HTML/CSS/JavaScript tĩnh với **16 bộ đề, 960 câu hỏi**. Giao diện tiếng Việt, dùng được trên máy tính và điện thoại.

Có thêm **Bộ không trùng: 407 câu**, gộp **553 lượt lặp** từ đủ 960 câu. Chọn nút tím ở đầu danh sách bộ đề để học nhanh. Cả 16 đề cũ, số câu, ảnh và đáp án nguồn vẫn giữ nguyên.

Việc gộp dựa trên nội dung câu hỏi, tập lựa chọn và hình minh họa; đảo thứ tự A/B/C/D vẫn tính là trùng. Những bản khác lựa chọn (kể cả bản thiếu lựa chọn) được giữ riêng. Mặt đáp án có danh sách các vị trí xuất hiện, đáp án từng bản và nút mở câu trong đề gốc. 21 nhóm có đáp án nguồn không thống nhất được cảnh báo và không dùng để chấm điểm trong bộ mới. Tiến độ của câu đại diện được dùng chung với câu đó trong đề gốc.

## Mở để học

Mở `index.html` bằng Chrome, Edge hoặc Firefox. Không cần đăng nhập, cài thư viện hay chạy bước build. Các ảnh đề phải được giữ nguyên trong 16 thư mục đi kèm.

Hoặc chạy máy chủ cục bộ:

```powershell
python -m http.server 4173 --bind 127.0.0.1
```

Sau đó mở <http://127.0.0.1:4173/>.

## Cách học

- **Thẻ ghi nhớ:** xem câu hỏi, lật đáp án, chọn “Đã nhớ” hoặc “Cần ôn lại”.
- **Luyện tập:** chọn A/B/C/D, hỗ trợ câu nhiều đáp án, chấm ngay và ghi nhận tiến độ.
- **Kiểm tra:** bài ngẫu nhiên 20 hoặc 60 câu, giữ lựa chọn khi chuyển câu, chỉ chấm sau khi nộp; có ôn lại câu sai.
- Lọc theo bộ đề, câu đã đánh dấu, câu đã nhớ hoặc cần ôn. Có tìm kiếm nội dung, trộn thẻ, phóng to ảnh và giao diện tối.
- Tiến độ và dấu sao chỉ nằm trong `localStorage` của trình duyệt đang dùng. Mở bằng địa chỉ hoặc trình duyệt khác sẽ có tiến độ riêng. Không gửi dữ liệu học lên máy chủ.

**Phím tắt:** `←` / `→` chuyển câu, `Space` lật thẻ khi không đang chọn nút, `1`–`4` chọn A–D, `/` tìm kiếm, `Esc` đóng ảnh phóng to.

## Dữ liệu và đáp án

Ảnh gốc lấy từ [diễn đàn ITE302c trên FuExam](https://fuexam.me/forums/ite302c.213/). Đáp án là **tham khảo**, được trích từ ảnh/bài đăng và đối chiếu học liệu; không phải đáp án chính thức của trường.

- 9 câu có ghi chú về thiếu lựa chọn, số lượng đáp án hoặc mâu thuẫn nguồn. Các câu này có thể học bằng thẻ nhưng **không đưa vào bài kiểm tra tính điểm**.
- Riêng SU24 FE câu 54: ảnh chỉ có A/B/C, đều hợp lý, dù ghi chọn một. Ký hiệu ABC dùng để ôn nội dung, không khẳng định đáp án đơn chính thức.
- Ảnh được căn khung bằng SVG để dễ đọc. 120 vùng đáp án in sẵn được che ở mặt câu hỏi. Ảnh gốc trong thư mục không bị sửa; liên kết “Xem ảnh gốc” nằm trong mặt đáp án.
- Những câu đối chiếu được có bản chữ để đọc dễ hơn trên điện thoại; luôn có thể chuyển về ảnh đề. Câu dùng biểu đồ hoặc chưa đối chiếu đủ chữ sẽ hiển thị ảnh, có phóng to và cuộn ngang.
- Tìm kiếm dựa trên bản chữ và nội dung nhận dạng từ ảnh; từ khóa bị nhận dạng sai có thể không tìm được.

## Cấu trúc

```text
index.html            Giao diện
styles.css            Bố cục responsive và hai giao diện màu
app.js                Thẻ, luyện tập, kiểm tra, bộ lọc, localStorage
data.js               Bộ dữ liệu dùng trực tiếp, không cần fetch
unique-data.js        407 nhóm câu, bản đại diện và toàn bộ vị trí xuất hiện
favicon.svg           Biểu tượng
ITE302c_*/             960 ảnh câu hỏi
scripts/build-data.py  Công cụ tạo data.js từ dữ liệu đối chiếu cục bộ
scripts/build-unique.py  Tạo lại bộ không trùng bằng Python chuẩn
scripts/dedup-identities.json  Nội dung dùng đối chiếu cho đủ 960 câu
scripts/validate.mjs   Kiểm tra tính toàn vẹn dữ liệu và đường dẫn ảnh
```

`data.js` đã được tạo sẵn. Công cụ Python chỉ cần khi cập nhật lại dữ liệu nguồn; cần Python, Pillow, NumPy, RapidFuzz cùng các tệp đối chiếu cục bộ. Thư mục `_Ho_tro`, tệp đối chiếu riêng và cấu hình môi trường không được đưa lên GitHub.

Để tạo lại riêng bộ không trùng, chạy `python scripts/build-unique.py`. Công cụ này dùng bản đối chiếu công khai trong `scripts/dedup-identities.json`, kiểm tra đủ 960 câu và không ghi đè `data.js` hay ảnh gốc. `unique-data.js` lưu mã SHA-256 của bộ nguồn để phát hiện dữ liệu lệch phiên bản.

## GitHub Pages

Có thể phục vụ trực tiếp từ nhánh `main`, thư mục `/ (root)` trong **Settings → Pages → Deploy from a branch**. Không cần bundler hay GitHub Actions. Repo chứa mã nguồn; GitHub Pages chỉ có địa chỉ hoạt động sau khi tính năng Pages được bật.

## Kiểm tra

```powershell
node --check app.js
node scripts/validate.mjs
```

Các luồng lật thẻ, nhiều đáp án, lưu tiến độ, bài kiểm tra và ôn câu sai được kiểm tra trực tiếp trên trình duyệt trong quá trình xây dựng.
