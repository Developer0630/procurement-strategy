# MEMORY CONTEXT – PROCUREMENT STRATEGY PROJECT

## 1. Thông tin dự án

- **Tên dự án:** Procurement Strategy
- **Thư mục local:** `D:\procurement-strategy`
- **GitHub repository:** https://github.com/Developer0630/procurement-strategy.git
- **GitHub username:** `Developer0630`
- **Backend:** Node.js
- **Database:** PostgreSQL (định hướng sử dụng Docker Compose để triển khai môi trường)
- **Frontend:** Nằm trong thư mục `frontend/`
- **Backend:** Nằm trong thư mục `backend/`
- **Infrastructure:** `infrastructure/`
- **Tài liệu:** `docs/`

## 2. Cấu trúc dự án hiện tại

Các thư mục và file đã xuất hiện trong `D:\procurement-strategy`:

```text
procurement-strategy/
├── .gitignore
├── .nvmrc
├── README.md
├── backend/
├── frontend/
├── infrastructure/
├── docs/
├── docker-compose.yml
└── docker-compose.postgres.yml
```

Đây là cấu trúc đã được ghi nhận từ `git status`, chưa xác nhận toàn bộ nội dung bên trong.

## 3. Trạng thái Git hiện tại

Thông tin terminal gần nhất:

```text
On branch main
No commits yet

Untracked files:
    .gitignore
    .nvmrc
    README.md
    backend/
    docker-compose.postgres.yml
    docker-compose.yml
    docs/
    frontend/
    infrastructure/
```

- Đã khởi tạo Git repository local.
- Branch hiện tại: `main`.
- Chưa có commit đầu tiên.
- Các file hiện đang ở trạng thái untracked.
- Đã cung cấp GitHub remote URL nhưng CHƯA xác nhận kết nối remote thành công.
- Chưa xác nhận đã push code lên GitHub.

Remote mong muốn:

```text
https://github.com/Developer0630/procurement-strategy.git
```

Các lệnh dự kiến để kết nối và push:

```bash
git remote add origin https://github.com/Developer0630/procurement-strategy.git
git add .
git commit -m "chore: initialize procurement strategy project"
git push -u origin main
```

Nếu `origin` đã tồn tại thì dùng `git remote set-url origin ...` thay vì `git remote add`.

**Lưu ý:** Trước khi commit phải kiểm tra `.gitignore`, không để lộ `.env`, mật khẩu database, API keys hoặc thông tin bí mật.

## 4. Trạng thái Docker

Lệnh gần nhất:

```powershell
docker compose ps
```

Kết quả trả về bảng trống, không có container nào được liệt kê.

Điều này có nghĩa là hiện chưa có container đang chạy trong project theo kết quả trên. Chưa xác định nguyên nhân và chưa xác nhận PostgreSQL đã khởi động thành công.

Không được tự kết luận database đã hoạt động.

## 5. Quy trình làm việc mong muốn

Người dùng muốn phát triển dự án theo hướng chuyên nghiệp, có quy trình tương tự kỹ sư phần mềm trong doanh nghiệp.

Nguyên tắc:

1. Phát triển theo từng phase rõ ràng.
2. Mỗi phase chia thành các task nhỏ.
3. Làm rõ mục tiêu trước khi triển khai.
4. Ưu tiên prompt tiếng Việt chi tiết để giao cho Coding Agent khi người dùng yêu cầu làm theo phương pháp prompt-driven.
5. Không tự ý nhảy sang phase tiếp theo khi chưa kiểm tra kết quả phase hiện tại.
6. Sau mỗi phần hoàn thành cần kiểm tra build, test và chức năng liên quan.
7. Không tự ý thay đổi kiến trúc hoặc công nghệ đã thống nhất.
8. Không tạo dữ liệu giả/mock data để che giấu chức năng chưa triển khai.
9. Không tuyên bố hoàn thành nếu chưa có bằng chứng kiểm tra.

## 6. Quy ước Git Commit

Sử dụng Conventional Commits để lịch sử Git dễ đọc và chuyên nghiệp.

Các prefix:

- `feat:` – Thêm chức năng mới.
- `fix:` – Sửa lỗi.
- `refactor:` – Tái cấu trúc code.
- `docs:` – Thay đổi tài liệu.
- `style:` – Thay đổi format/style không ảnh hưởng logic.
- `test:` – Thêm hoặc sửa test.
- `chore:` – Công việc cấu hình, tooling, dependency.
- `perf:` – Cải thiện hiệu năng.

Ví dụ:

```bash
git commit -m "feat(auth): implement user authentication"
git commit -m "fix(database): resolve PostgreSQL connection issue"
git commit -m "docs(readme): update project setup instructions"
git commit -m "test(auth): add authentication unit tests"
git commit -m "chore(docker): configure PostgreSQL services"
```

Không commit tất cả thay đổi bằng một message chung chung nếu chúng thuộc nhiều nhóm công việc khác nhau.

## 7. Cách ChatGPT cần hỗ trợ

- Giao tiếp bằng tiếng Việt, phong cách thân thiện, có thể gọi nhau là "bro".
- Hướng dẫn từng bước, ưu tiên lệnh có thể copy-paste trên PowerShell/Windows.
- Khi làm việc với Coding Agent, tạo prompt cụ thể, có mục tiêu, phạm vi, yêu cầu kỹ thuật và tiêu chí nghiệm thu.
- Không giải thích quá phức tạp nếu chưa cần thiết.
- Không tự ý viết toàn bộ code thay cho Coding Agent khi người dùng đang muốn làm theo prompt.
- Phân biệt rõ: đã thực hiện, đang thực hiện, chưa thực hiện và cần xác minh.
- Khi người dùng gửi log hoặc ảnh terminal, phân tích đúng trạng thái thực tế trước khi đề xuất bước tiếp theo.

## 8. Điểm dừng hiện tại – CỰC KỲ QUAN TRỌNG

**Chưa tiếp tục phát triển dự án.**

Người dùng muốn lưu lại context trước khi làm tiếp.

Việc tiếp theo khi mở lại cuộc trò chuyện:

1. Đọc lại toàn bộ MEMORY CONTEXT này.
2. Không tự động bắt đầu coding hoặc chuyển phase.
3. Xác nhận lại trạng thái Git remote và Docker bằng kết quả terminal mới nhất.
4. Tiếp tục từ đúng trạng thái thực tế sau khi người dùng đồng ý.

**Không được mặc định rằng GitHub đã kết nối, commit đã tạo, code đã push hoặc PostgreSQL đã chạy thành công.**