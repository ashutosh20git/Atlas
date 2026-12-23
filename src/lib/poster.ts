function seek(video: HTMLVideoElement, time: number) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('This video took too long to read')), 12_000);
    video.onseeked = () => { clearTimeout(timer); resolve(); };
    video.onerror = () => { clearTimeout(timer); reject(new Error('This browser cannot read the video')); };
    video.currentTime = time;
  });
}

function draw(source: CanvasImageSource, width: number, height: number, crop?: { ratio: number; width: number }) {
  const canvas = document.createElement('canvas');
  let [x, y, w, h] = [0, 0, width, height];
  if (crop) {
    if (width / height > crop.ratio) { w = height * crop.ratio; x = (width - w) / 2; }
    else { h = width / crop.ratio; y = (height - h) / 2; }
  }
  canvas.width = Math.round(Math.min(w, crop?.width || 1280));
  canvas.height = Math.max(1, Math.round(canvas.width * h / w));
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, x, y, w, h, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
}

/** Frames from a video file or link, at the given fractions of its length. */
export async function frames(source: File | string, at = [0.1, 0.3, 0.5, 0.75]): Promise<{ images: Blob[]; duration: number }> {
  const video = document.createElement('video');
  const url = typeof source === 'string' ? source : URL.createObjectURL(source);
  const images: Blob[] = [];
  let duration = 0;
  try {
    if (typeof source === 'string') video.crossOrigin = 'anonymous';
    video.preload = 'auto';
    video.muted = true;
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('This video took too long to read')), 12_000);
      video.onloadeddata = () => { clearTimeout(timer); resolve(); };
      video.onerror = () => { clearTimeout(timer); reject(new Error('This browser cannot read the video')); };
      video.src = url;
    });
    duration = Number.isFinite(video.duration) ? video.duration : 0;
    for (const part of duration ? at : [0]) {
      if (duration) await seek(video, duration * part);
      const image = video.videoWidth ? await draw(video, video.videoWidth, video.videoHeight) : null;
      if (image) images.push(image);
    }
  } catch { /* Whatever was captured before the problem is still useful. */ }
  finally {
    video.onerror = null;
    video.removeAttribute('src');
    video.load();
    if (typeof source !== 'string') URL.revokeObjectURL(url);
  }
  return { images, duration };
}

export async function makePoster(file: File): Promise<Blob | null> {
  return (await frames(file, [0.25])).images[0] || null;
}

/** A picture cut to shape and made small enough to load quickly. */
export async function fitImage(file: File, ratio: number, width: number): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('Choose a JPG, PNG or WebP picture.')); image.src = url; });
    const result = await draw(image, image.naturalWidth, image.naturalHeight, { ratio, width });
    if (!result) throw new Error('This picture could not be read.');
    return result;
  } finally { URL.revokeObjectURL(url); }
}
