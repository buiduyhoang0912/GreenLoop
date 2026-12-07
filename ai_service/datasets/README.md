# GreenLoop AI Datasets

Thư mục này dành cho dataset huấn luyện & kiểm thử mô hình Vision (YOLO / Classification) cho 9 lớp vật liệu:
1. `PET`
2. `HDPE`
3. `PP`
4. `PAPER_CARTON`
5. `METAL`
6. `GLASS`
7. `ORGANIC`
8. `HAZARDOUS_BATTERY`
9. `MIXED_UNKNOWN`

Khi có file weights YOLO (`.pt`), đặt đường dẫn vào biến môi trường `YOLO_MODEL_PATH` trong `ai_service/.env` để tự động kích hoạt suy luận bằng mô hình thật.
