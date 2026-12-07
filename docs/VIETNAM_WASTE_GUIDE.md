# Hệ thống Phân loại Rác 3 Tầng GreenLoop (Chuẩn Việt Nam)

Tham chiếu **Điều 75 Luật Bảo vệ môi trường 2020**, **Công văn 9368/BTNMT-KSONMT (02/11/2023)** và **Thông tư 07/2025/TT-BTNMT**.

## Tầng 1 — 3 Nhóm Pháp lý Chính
1. **Nhóm 1: Chất thải có khả năng tái sử dụng, tái chế** (`R01` – `R08`)
2. **Nhóm 2: Chất thải thực phẩm** (`F01` – `F02`)
3. **Nhóm 3: Chất thải rắn sinh hoạt khác** (chia thành: Nguy hại `H01`–`H04`, Cồng kềnh `C01`–`C03`, Khác còn lại `O01`–`O04`)

## Tầng 2 & Mã Vật Liệu Trong Hệ Thống
| Mã hệ thống | Mã CV/Nhóm | Tên hiển thị | Nhóm pháp lý |
|---|---|---|---|
| `PAPER_CARTON` | `R01` | Giấy và Carton | Nhóm 1 – Tái chế |
| `PET`, `HDPE`, `PP`, `LDPE` | `R02` | Nhựa tái chế (Số 1, 2, 5, 4) | Nhóm 1 – Tái chế |
| `METAL` | `R03` | Kim loại (Nhôm, Sắt, Thép, Đồng, Inox) | Nhóm 1 – Tái chế |
| `GLASS` | `R04` | Thủy tinh tái chế | Nhóm 1 – Tái chế |
| `TEXTILE` | `R05` | Vải, Quần áo & Giày dép | Nhóm 1 – Tái sử dụng / Tái chế |
| `E_WASTE` | `R08` | Thiết bị điện & điện tử (E-waste) | Nhóm 1 – Thu hồi riêng |
| `ORGANIC` | `F01 / F02` | Thức ăn thừa, Rau củ quả | Nhóm 2 – Thực phẩm |
| `HAZARDOUS_BATTERY` | `H01` | Pin & Ắc quy | Nhóm 3 – Nguy hại |
| `HAZARDOUS_BULB_CHEM` | `H02 / H03` | Bóng đèn thủy ngân & Hóa chất | Nhóm 3 – Nguy hại |
| `BULKY` | `C01 / C02` | Chất thải cồng kềnh | Nhóm 3 – Cồng kềnh |
| `PS_FOAM`, `NON_RECYCLABLE` | `O01..O04` | Rác vệ sinh (khẩu trang, bỉm), Hộp xốp, Gốm sứ vỡ, Vỏ trứng/Bã cà phê (CV 9368) | Nhóm 3 – Khác còn lại |
| `MIXED_UNKNOWN` | `CHECK` | Vật liệu chưa rõ / Ảnh mờ | Cần xác nhận thủ công |
