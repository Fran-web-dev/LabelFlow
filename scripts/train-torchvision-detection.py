"""Fine-tune a TorchVision Faster R-CNN model on a LabelFlow COCO export."""

import argparse
import json
from pathlib import Path

import torch
from PIL import Image
from torch.utils.data import DataLoader, Dataset
from torchvision.models.detection import fasterrcnn_resnet50_fpn
from torchvision.models.detection.faster_rcnn import FastRCNNPredictor
from torchvision.transforms.functional import pil_to_tensor


class CocoDetectionDataset(Dataset):
    def __init__(self, root: Path, split: str):
        self.root = root
        self.split = split
        annotation_path = root / "annotations" / f"instances_{split}.json"
        data = json.loads(annotation_path.read_text(encoding="utf-8"))
        self.images = data["images"]
        self.categories = data["categories"]
        self.by_image = {image["id"]: [] for image in self.images}
        for annotation in data["annotations"]:
            self.by_image[annotation["image_id"]].append(annotation)

        category_ids = sorted(category["id"] for category in self.categories)
        if category_ids != list(range(1, len(category_ids) + 1)):
            raise ValueError("Category IDs must be contiguous and start at 1 (0 is background).")

    def __len__(self):
        return len(self.images)

    def __getitem__(self, index):
        image_info = self.images[index]
        image_path = self.root / "images" / self.split / image_info["file_name"]
        with Image.open(image_path) as source:
            image = pil_to_tensor(source.convert("RGB")).float() / 255.0

        boxes = []
        labels = []
        areas = []
        crowds = []
        for annotation in self.by_image[image_info["id"]]:
            x, y, width, height = annotation["bbox"]
            boxes.append([x, y, x + width, y + height])
            labels.append(annotation["category_id"])
            areas.append(annotation["area"])
            crowds.append(annotation.get("iscrowd", 0))

        target = {
            "boxes": torch.as_tensor(boxes, dtype=torch.float32).reshape(-1, 4),
            "labels": torch.as_tensor(labels, dtype=torch.int64),
            "image_id": torch.tensor(image_info["id"], dtype=torch.int64),
            "area": torch.as_tensor(areas, dtype=torch.float32),
            "iscrowd": torch.as_tensor(crowds, dtype=torch.int64),
        }
        return image, target


def collate_fn(batch):
    return tuple(zip(*batch))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", type=Path, default=Path("artifacts/cars-pytorch"))
    parser.add_argument("--epochs", type=int, default=5)
    parser.add_argument("--batch-size", type=int, default=2)
    parser.add_argument("--output", type=Path, default=Path("artifacts/cars-pytorch/model.pth"))
    args = parser.parse_args()
    if args.epochs < 1 or args.batch_size < 1:
        parser.error("--epochs and --batch-size must be positive")

    torch.manual_seed(7)
    train_data = CocoDetectionDataset(args.data, "train")
    if not len(train_data):
        raise ValueError("The training split is empty.")
    train_loader = DataLoader(
        train_data,
        batch_size=args.batch_size,
        shuffle=True,
        num_workers=0,
        collate_fn=collate_fn,
    )

    model = fasterrcnn_resnet50_fpn(weights="DEFAULT")
    feature_count = model.roi_heads.box_predictor.cls_score.in_features
    model.roi_heads.box_predictor = FastRCNNPredictor(feature_count, len(train_data.categories) + 1)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model.to(device)

    optimizer = torch.optim.SGD(
        (parameter for parameter in model.parameters() if parameter.requires_grad),
        lr=0.005,
        momentum=0.9,
        weight_decay=0.0005,
    )
    for epoch in range(args.epochs):
        model.train()
        total_loss = 0.0
        for images, targets in train_loader:
            images = [image.to(device) for image in images]
            targets = [{key: value.to(device) for key, value in target.items()} for target in targets]
            loss_items = model(images, targets)
            loss = sum(loss_items.values())
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            total_loss += loss.item()
        print(f"epoch {epoch + 1}/{args.epochs} loss={total_loss / len(train_loader):.4f}")

    args.output.parent.mkdir(parents=True, exist_ok=True)
    torch.save(
        {
            "model_state_dict": model.state_dict(),
            "categories": train_data.categories,
            "num_classes": len(train_data.categories) + 1,
        },
        args.output,
    )
    print(f"Saved weights to {args.output.resolve()} (device: {device})")
    print("This script trains weights only; it does not calculate validation metrics.")


if __name__ == "__main__":
    main()
