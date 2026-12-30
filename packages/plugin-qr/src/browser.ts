/**
 * @stufftr/plugin-qr/browser - Reads QR codes from a photo or the camera, on the device. No UI.
 */

/** What this uses of the browser's `BarcodeDetector`; TypeScript has no types for it */
interface Detector {
  detect(image: ImageBitmapSource): Promise<readonly { rawValue: string }[]>;
}
interface DetectorClass {
  new (options: { formats: ['qr_code'] }): Detector;
  getSupportedFormats(): Promise<readonly string[]>;
}

/** The browser's own detector; where it has none (Firefox, Safari), a decoder loads */
async function loadDetector(): Promise<Detector> {
  const Native = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  const formats = await Native?.getSupportedFormats().catch((): readonly string[] => []);
  const Used = Native && formats?.includes('qr_code') ? Native : undefined;
  const Detect = Used ?? (await import('qr/decode.js')).BarcodeDetector;
  return new Detect({ formats: ['qr_code'] });
}

const state: { detector?: Promise<Detector> } = {};

/** The text of a QR code in an image (a file, a canvas, a playing video); undefined without one */
export async function readQr(image: ImageBitmapSource): Promise<string | undefined> {
  state.detector ??= loadDetector();
  try {
    const [code] = await (await state.detector).detect(image);
    return code?.rawValue || undefined;
  } catch (error) {
    // The decoder didn't load: tried again with the next image
    if (!(await state.detector.catch(() => undefined))) {
      state.detector = undefined;
      throw error;
    }
    return undefined;
  }
}
