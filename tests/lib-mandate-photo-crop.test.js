// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cropMandatePhotoFile,
  cropPaperImage,
  detectPaperQuad,
  largestComponent,
  warpPaperQuad,
} from '../lib/mandate-photo-crop.mjs';

function blank(width, height, color = [36, 36, 36]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < data.length; index += 4) {
    data[index] = color[0];
    data[index + 1] = color[1];
    data[index + 2] = color[2];
    data[index + 3] = 255;
  }
  return { width, height, data };
}

function paint(image, x0, y0, x1, y1, color = [246, 246, 246]) {
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const offset = (y * image.width + x) * 4;
      image.data[offset] = color[0];
      image.data[offset + 1] = color[1];
      image.data[offset + 2] = color[2];
    }
  }
}

function paintQuad(image, quad, color = [246, 246, 246]) {
  const minX = Math.max(0, Math.floor(Math.min(...quad.map((point) => point.x))));
  const maxX = Math.min(image.width - 1, Math.ceil(Math.max(...quad.map((point) => point.x))));
  const minY = Math.max(0, Math.floor(Math.min(...quad.map((point) => point.y))));
  const maxY = Math.min(image.height - 1, Math.ceil(Math.max(...quad.map((point) => point.y))));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (!inside(quad, x + 0.5, y + 0.5)) continue;
      const offset = (y * image.width + x) * 4;
      image.data[offset] = color[0];
      image.data[offset + 1] = color[1];
      image.data[offset + 2] = color[2];
    }
  }
}

function inside(quad, x, y) {
  let odd = false;
  for (let index = 0, prev = quad.length - 1; index < quad.length; prev = index, index += 1) {
    const current = quad[index];
    const last = quad[prev];
    if (current.y > y === last.y > y) continue;
    const at = ((last.x - current.x) * (y - current.y)) / (last.y - current.y) + current.x;
    if (x < at) odd = !odd;
  }
  return odd;
}

function portraitPhoto() {
  const image = blank(240, 340);
  paint(image, 40, 36, 200, 262);
  paint(image, 58, 70, 180, 78, [40, 40, 40]);
  paint(image, 8, 8, 16, 16);
  return image;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('mandate photo crop', () => {
  it('erkennt fehlendes oder zu kleines Bild nicht als A4-Seite', () => {
    expect(detectPaperQuad(null)).toBeNull();
    expect(
      detectPaperQuad({ width: 20, height: 40, data: new Uint8ClampedArray(20 * 40 * 4) })
    ).toBeNull();
    expect(
      detectPaperQuad({ width: 40, height: 20, data: new Uint8ClampedArray(40 * 20 * 4) })
    ).toBeNull();
    expect(detectPaperQuad({ width: 40, height: 40 })).toBeNull();
    expect(cropPaperImage(blank(80, 80))).toBeNull();
  });

  it('schneidet ein dunkles Foto auf das helle A4-Blatt zu', () => {
    const image = portraitPhoto();
    const quad = detectPaperQuad(image);
    expect(quad).toHaveLength(4);
    const cropped = cropPaperImage(image);
    expect(cropped.width).toBeLessThan(image.width);
    expect(cropped.height).toBeGreaterThan(cropped.width);
    expect(cropped.height / cropped.width).toBeCloseTo(297 / 210, 1);
    const center =
      (Math.floor(cropped.height / 2) * cropped.width + Math.floor(cropped.width / 2)) * 4;
    expect(cropped.data[center]).toBeGreaterThan(200);

    const laterSpeck = portraitPhoto();
    paint(laterSpeck, 220, 320, 228, 328);
    expect(detectPaperQuad(laterSpeck)).toHaveLength(4);

    const edgePaper = blank(80, 100, [246, 246, 246]);
    paint(edgePaper, 24, 28, 56, 72, [20, 20, 20]);
    detectPaperQuad(edgePaper);

    const edgeMask = new Uint8Array(16);
    edgeMask.fill(1);
    expect(largestComponent(edgeMask, 4, 4).count).toBe(16);
  });

  it('erkennt ein quer fotografiertes A4-Blatt', () => {
    const image = blank(340, 240);
    paint(image, 36, 40, 262, 200);
    const cropped = cropPaperImage(image);
    expect(cropped.width).toBeGreaterThan(cropped.height);
  });

  it('erkennt ein gedrehtes Blatt und ein großes Foto', () => {
    const rotated = blank(260, 320);
    paintQuad(rotated, [
      { x: 70, y: 28 },
      { x: 230, y: 70 },
      { x: 188, y: 292 },
      { x: 28, y: 248 },
    ]);
    expect(detectPaperQuad(rotated)).toHaveLength(4);

    const large = blank(800, 1100);
    paint(large, 90, 80, 710, 980);
    const cropped = cropPaperImage(large);
    expect(Math.max(cropped.width, cropped.height)).toBeLessThanOrEqual(2000);
    expect(cropped.width).toBeLessThan(large.width);
  });

  it('lässt ein bereits volles oder unpassendes Blatt unverändert', () => {
    const full = cropPaperImage(blank(120, 170, [250, 250, 250]));
    expect(full.width).toBeGreaterThan(100);
    expect(cropPaperImage(blank(1200, 1700, [250, 250, 250]))).toBeNull();
    const distant = blank(400, 560);
    paint(distant, 140, 195, 260, 365);
    expect(cropPaperImage(distant)).toBeNull();
    const similar = blank(240, 340, [120, 120, 120]);
    paint(similar, 40, 36, 200, 262, [132, 132, 132]);
    expect(detectPaperQuad(similar)).toHaveLength(4);
    const square = blank(180, 180);
    paint(square, 30, 30, 150, 150);
    expect(cropPaperImage(square)).toBeNull();
    const strip = blank(220, 120);
    paint(strip, 10, 40, 210, 70);
    expect(cropPaperImage(strip)).toBeNull();
    const tiny = blank(160, 220);
    paint(tiny, 70, 90, 86, 112);
    expect(cropPaperImage(tiny)).toBeNull();
    const framed = blank(160, 226, [20, 20, 20]);
    paint(framed, 1, 1, 159, 225);
    expect(cropPaperImage(framed).width).toBeGreaterThan(100);
    const dark = blank(160, 220, [12, 12, 12]);
    expect(cropPaperImage(dark)).toBeNull();
  });

  it('behält bei kleinem Ausschnitt oder ungültigem Viereck das Original', () => {
    const small = blank(36, 50);
    paint(small, 3, 3, 33, 47);
    expect(detectPaperQuad(small)).toHaveLength(4);
    expect(cropPaperImage(small)).toBeNull();
    const image = portraitPhoto();
    expect(
      warpPaperQuad(image, [
        { x: 10, y: 10 },
        { x: 20, y: 10 },
        { x: 30, y: 10 },
        { x: 40, y: 10 },
      ])
    ).toBeNull();
    const warped = warpPaperQuad(image, [
      { x: -4, y: -3 },
      { x: 230, y: 8 },
      { x: 236, y: 330 },
      { x: 6, y: 320 },
    ]);
    expect(warped.width).toBeGreaterThan(32);
    expect(
      warpPaperQuad(image, [
        { x: 0, y: 40 },
        { x: 80, y: 40 },
        { x: 160, y: 40 },
        { x: 230, y: 40 },
      ])
    ).toBeNull();
    expect(
      warpPaperQuad(image, [
        { x: 10, y: 10 },
        { x: 50, y: 10 },
        { x: 50, y: 30 },
        { x: 10, y: 30 },
      ])
    ).toBeNull();
    expect(
      warpPaperQuad(image, [
        { x: 8, y: 12 },
        { x: 228, y: 4 },
        { x: 210, y: 332 },
        { x: 18, y: 318 },
      ]).width
    ).toBeGreaterThan(32);
  });

  it('liefert die zugeschnittene Datei und sonst das Original', async () => {
    const source = portraitPhoto();
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        drawImage() {},
        getImageData: () => source,
        createImageData: (width, height) => ({
          data: new Uint8ClampedArray(width * height * 4),
          width,
          height,
        }),
        putImageData() {},
      }),
      toBlob: (done) =>
        done(new Blob([Uint8Array.from([0xff, 0xd8, 0xff])], { type: 'image/jpeg' })),
    };
    vi.spyOn(document, 'createElement').mockImplementation((tag) =>
      tag === 'canvas' ? canvas : Document.prototype.createElement.call(document, tag)
    );
    const close = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: source.width, height: source.height, close }))
    );
    const file = new File([Uint8Array.from([0xff, 0xd8, 0xff])], 'Ordner/Scan.PNG', {
      type: 'image/png',
    });
    const cropped = await cropMandatePhotoFile(file);
    expect(cropped).not.toBe(file);
    expect(cropped.name).toBe('Scan.jpg');
    expect(
      (await cropMandatePhotoFile(new File([Uint8Array.from([0xff, 0xd8, 0xff])], '.png'))).name
    ).toBe('beitrittserklaerung.jpg');
    expect(
      (
        await cropMandatePhotoFile({
          size: 4,
          type: 'image/png',
          arrayBuffer: async () => Uint8Array.from([0xff, 0xd8, 0xff]).buffer,
        })
      ).name
    ).toBe('beitrittserklaerung.jpg');
    expect(cropped.type).toBe('image/jpeg');
    expect(close).toHaveBeenCalled();

    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async (_file, options) => {
        if (options) throw new Error('orientation');
        return { width: source.width, height: source.height };
      })
    );
    expect((await cropMandatePhotoFile(file)).name).toBe('Scan.jpg');

    const empty = blank(80, 80);
    canvas.getContext = () => ({
      drawImage() {},
      getImageData: () => empty,
      createImageData: (width, height) => ({
        data: new Uint8ClampedArray(width * height * 4),
        width,
        height,
      }),
      putImageData() {},
    });
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 80, height: 80, close }))
    );
    expect(await cropMandatePhotoFile(file)).toBe(file);

    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 80, height: 16, close }))
    );
    canvas.getContext = () => ({
      drawImage() {},
      getImageData: () => blank(80, 16),
      createImageData: (width, height) => ({
        data: new Uint8ClampedArray(width * height * 4),
        width,
        height,
      }),
      putImageData() {},
    });
    expect(await cropMandatePhotoFile(file)).toBe(file);

    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 16, height: 16, close }))
    );
    canvas.getContext = () => ({
      drawImage() {},
      getImageData: () => blank(16, 16),
      createImageData: (width, height) => ({
        data: new Uint8ClampedArray(width * height * 4),
        width,
        height,
      }),
      putImageData() {},
    });
    expect(await cropMandatePhotoFile(file)).toBe(file);
  });

  it('fällt auf das Original zurück wenn Lesen oder Speichern scheitert', async () => {
    const file = new File([Uint8Array.from([0xff, 0xd8, 0xff])], '.png', { type: 'image/png' });
    expect(await cropMandatePhotoFile(null)).toBeNull();
    expect(await cropMandatePhotoFile({ size: 4 })).toEqual({ size: 4 });
    expect(
      await cropMandatePhotoFile(new File([], 'leer.jpg', { type: 'image/jpeg' }))
    ).toBeInstanceOf(File);

    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        throw new Error('bitmap');
      })
    );
    expect(await cropMandatePhotoFile(file)).toBe(file);

    const source = portraitPhoto();
    let blobs = 0;
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        drawImage() {},
        getImageData: () => source,
        createImageData: (width, height) => ({
          data: new Uint8ClampedArray(width * height * 4),
          width,
          height,
        }),
        putImageData() {},
      }),
      toBlob: (done) => {
        blobs += 1;
        if (blobs === 1) done(null);
        else if (blobs === 2) done(new Blob([], { type: 'image/jpeg' }));
        else done(new Blob([new Uint8Array(4 * 1024 * 1024 + 8)], { type: 'image/jpeg' }));
      },
    };
    vi.spyOn(document, 'createElement').mockImplementation((tag) =>
      tag === 'canvas' ? canvas : Document.prototype.createElement.call(document, tag)
    );
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: source.width, height: source.height, close() {} }))
    );
    expect(await cropMandatePhotoFile(file)).toBe(file);
    expect(blobs).toBe(3);

    blobs = 0;
    canvas.toBlob = (done) => {
      blobs += 1;
      if (blobs === 1)
        done(new Blob([new Uint8Array(4 * 1024 * 1024 + 8)], { type: 'image/jpeg' }));
      else done(new Blob([Uint8Array.from([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }));
    };
    const smaller = await cropMandatePhotoFile(
      new File([Uint8Array.from([1])], '', { type: 'image/jpeg' })
    );
    expect(smaller.name).toBe('beitrittserklaerung.jpg');

    vi.stubGlobal('createImageBitmap', undefined);
    const image = {
      naturalWidth: source.width,
      naturalHeight: source.height,
      set src(_value) {
        queueMicrotask(() => this.onload());
      },
    };
    vi.stubGlobal(
      'Image',
      vi.fn(function ImageMock() {
        return image;
      })
    );
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:foto',
      revokeObjectURL: vi.fn(),
    });
    canvas.toBlob = (done) =>
      done(new Blob([Uint8Array.from([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }));
    canvas.getContext = () => ({
      drawImage() {},
      getImageData: () => source,
      createImageData: (width, height) => ({
        data: new Uint8ClampedArray(width * height * 4),
        width,
        height,
      }),
      putImageData() {},
    });
    expect((await cropMandatePhotoFile(file)).type).toBe('image/jpeg');

    image.set = undefined;
    vi.stubGlobal(
      'Image',
      vi.fn(function ImageMock() {
        return {
          set src(_value) {
            queueMicrotask(() => this.onerror());
          },
        };
      })
    );
    expect(await cropMandatePhotoFile(file)).toBe(file);
  });
});
