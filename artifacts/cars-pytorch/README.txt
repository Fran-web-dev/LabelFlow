PyTorch/TorchVision object-detection dataset.

This folder contains COCO-format bounding boxes in pixel xywh coordinates,
two training images, two validation images, and the original image files.
Categories use ID 1 for car and ID 2 for airplane (TorchVision reserves 0 for background).

The reusable training loader is scripts/train-torchvision-detection.py.
From the LabelFlow project root, run:
  python scripts/train-torchvision-detection.py --data artifacts/cars-pytorch --epochs 5

Install a compatible PyTorch and TorchVision build for your computer first,
then install Pillow. The first run downloads pretrained Faster R-CNN weights.
See https://pytorch.org/get-started/locally/ for the matching PyTorch install command.

This four-image sample can only check that the pipeline runs; it is far too
small to produce a useful model or meaningful validation metrics.
