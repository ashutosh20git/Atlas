export function makePoster(file: File): Promise<Blob | null> {
  return new Promise(resolve => {
    const video = document.createElement('video');
    const source = URL.createObjectURL(file);
    let settled = false;
    const finish = (poster: Blob | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(source);
      resolve(poster);
    };
    const capture = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(video.videoWidth, 640);
        canvas.height = Math.max(1, Math.round(canvas.width * video.videoHeight / video.videoWidth));
        canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(blob => finish(blob), 'image/jpeg', 0.76);
      } catch { finish(null); }
    };
    const timeout = window.setTimeout(() => finish(null), 12_000);
    video.preload = 'auto';
    video.muted = true;
    video.onloadeddata = () => {
      if (video.duration > 4 && Number.isFinite(video.duration)) {
        video.onseeked = capture;
        video.currentTime = Math.min(video.duration * 0.25, 30);
      } else capture();
    };
    video.onerror = () => finish(null);
    video.src = source;
  });
}
