# ML Models

Model files are downloaded by `scripts/fetch-models.sh` and are never committed to git.

## Object detector (Phase 5)

| Field | Value |
|---|---|
| Name | TBD — to be chosen in Phase 5 |
| Candidates | YOLOX-Nano (Apache-2.0), SSDLite-MobileNetV2 (Apache-2.0), YOLOv8n / YOLO11n (AGPL-3.0 — fine for private use, owner informed) |
| Format | ONNX, int8 or fp16 quantised, 320×320 input |
| Source URL | TBD |
| SHA256 | TBD |
| Licence | TBD |

## Face detector (Phase 6, only if owner opts in)

| Field | Value |
|---|---|
| Name | TBD — candidates: SCRFD-500M, BlazeFace |
| Source URL | TBD |
| SHA256 | TBD |
| Licence | TBD — verify no commercial restriction before use |

## Face embedder (Phase 6, only if owner opts in)

| Field | Value |
|---|---|
| Name | TBD — candidates: MobileFaceNet (128 or 512 dims) |
| Source URL | TBD |
| SHA256 | TBD |
| Licence | TBD |
