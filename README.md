# AegisLedger Core (Tiếng Việt / English)

Hệ thống **Sổ cái Kép (Double-Entry Bookkeeping & Financial Ledger Engine)** chuẩn doanh nghiệp, thiết kế theo **Clean Architecture**, **DDD**, và **PostgreSQL ACID Pessimistic Locking**.

Enterprise Double-Entry Bookkeeping & Financial Ledger Engine built with **Clean Architecture**, **DDD**, and **PostgreSQL ACID Pessimistic Locking**.

---

## Khởi chạy nhanh / Quick Start

```bash
cd aegis-ledger
cp .env.example .env
docker compose up --build
```

Sau khi container khởi chạy thành công, mở trên trình duyệt:
- **Giao diện Test Workbench (hỗ trợ Tiếng Việt / English)**: `http://localhost:3000/` hoặc `http://localhost:3000/workbench`
- **Kiểm tra sức khỏe & kết nối PostgreSQL (`SELECT 1`)**: `http://localhost:3000/health`
- **REST API**: `http://localhost:3000/v1/...` (và `/api/v1/...`)

Xem tài liệu kiến trúc và API chi tiết tại [`aegis-ledger/README.md`](./aegis-ledger/README.md).
