# Mushaf & Tulis — Custom Arabic Handwriting Model (Lapisan 2 Pipeline)

Folder ini disiapkan untuk melatih model pengenalan tulisan tangan Arab ringan (**PyTorch -> ONNX**) agar dapat berjalan **100% offline di browser** via `onnxruntime-web`.

## Struktur
- `requirements.txt` — Dependensi Python minimal (`torch`, `torchvision`, `onnx`, `pillow`, `numpy`).
- `generate_synthetic_dataset.py` — Generator dataset sintetis 28 huruf Hijaiyah (`ا`–`ي`) dengan simulasi pena Qalam & augmentasi tulisan tangan.
- `train_hijaiyah_cnn.py` — Training `HijaiyahNet` (CNN ringan 28 kelas) dan export ke `../public/models/hijaiyah-cnn.onnx`.

## Cara Menjalankan (Tahap Lapisan 2)
```bash
cd ml-training
pip install -r requirements.txt
python generate_synthetic_dataset.py
python train_hijaiyah_cnn.py
```
