"""
Lightweight PyTorch CNN Trainer & ONNX Exporter for 28 Hijaiyah Letters.
Outputs ../public/models/hijaiyah-cnn.onnx for offline browser inference.
"""

from pathlib import Path
import torch
import torch.nn as nn
from torch.utils.data import DataLoader
from torchvision import datasets, transforms


class HijaiyahNet(nn.Module):
    def __init__(self, num_classes: int = 28) -> None:
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(1, 24, kernel_size=3, padding=1),
            nn.BatchNorm2d(24),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2),
            nn.Conv2d(24, 48, kernel_size=3, padding=1),
            nn.BatchNorm2d(48),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2),
            nn.Conv2d(48, 96, kernel_size=3, padding=1),
            nn.BatchNorm2d(96),
            nn.ReLU(inplace=True),
            nn.AdaptiveAvgPool2d((1, 1)),
        )
        self.classifier = nn.Sequential(
            nn.Flatten(),
            nn.Dropout(0.2),
            nn.Linear(96, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.classifier(self.features(x))


def train_and_export() -> None:
    root = Path(__file__).parent
    data_dir = root / "dataset" / "train"
    if not data_dir.exists():
        raise FileNotFoundError("Dataset tidak ditemukan. Jalankan generate_synthetic_dataset.py dulu.")

    transform = transforms.Compose([
        transforms.Grayscale(num_output_channels=1),
        transforms.Resize((64, 64)),
        transforms.ToTensor(),
        transforms.Normalize((0.5,), (0.5,)),
    ])
    dataset = datasets.ImageFolder(root=str(data_dir), transform=transform)
    loader = DataLoader(dataset, batch_size=32, shuffle=True)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = HijaiyahNet(num_classes=len(dataset.classes)).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
    criterion = nn.CrossEntropyLoss()

    model.train()
    for epoch in range(8):
        total_loss = 0.0
        for imgs, labels in loader:
            imgs, labels = imgs.to(device), labels.to(device)
            optimizer.zero_grad()
            out = model(imgs)
            loss = criterion(out, labels)
            loss.backward()
            optimizer.step()
            total_loss += loss.item()
        print(f"Epoch {epoch + 1}/8 — loss: {total_loss / len(loader):.4f}")

    export_path = root.parent / "public" / "models" / "hijaiyah-cnn.onnx"
    export_path.parent.mkdir(parents=True, exist_ok=True)
    model.eval().cpu()
    dummy = torch.randn(1, 1, 64, 64)
    torch.onnx.export(
        model,
        dummy,
        str(export_path),
        input_names=["input"],
        output_names=["logits"],
        opset_version=17,
    )
    print(f"Exported ONNX model to {export_path}")


if __name__ == "__main__":
    train_and_export()
