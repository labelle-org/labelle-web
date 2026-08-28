import type { BarcodeType, TapeSize } from "../types/label";

export const TAPE_SIZES: TapeSize[] = [6, 9, 12, 19, 24];

export const DEFAULT_MARGIN_PX = 56;
export const DEFAULT_FONT_SCALE = 90;

// Mirrors of MAX_BATCH_* in server/app.py. Kept in sync manually — the
// server is the source of truth and will reject out-of-range values with
// a 400. The client uses these to disable inputs at the cap so users
// don't discover the limit only at print time.
export const MAX_BATCH_COPIES = 999;
export const MAX_BATCH_PAUSE_SECONDS = 60;
export const MAX_BATCH_ROWS = 1000;

export const BARCODE_TYPES: { value: BarcodeType; label: string }[] = [
  { value: "code128", label: "CODE128" },
  { value: "code39", label: "CODE39" },
  { value: "codabar", label: "CODABAR" },
  { value: "ean13", label: "EAN13" },
  { value: "ean8", label: "EAN8" },
  { value: "upc", label: "UPC" },
  { value: "upca", label: "UPCA" },
  { value: "itf", label: "ITF" },
  { value: "isbn", label: "ISBN" },
  { value: "isbn10", label: "ISBN10" },
  { value: "isbn13", label: "ISBN13" },
  { value: "ean", label: "EAN" },
  { value: "ean14", label: "EAN14" },
  { value: "gs1", label: "GS1" },
  { value: "gs1_128", label: "GS1-128" },
];

export const LABEL_COLORS = [
  "white",
  "black",
  "yellow",
  "blue",
  "red",
  "green",
] as const;
