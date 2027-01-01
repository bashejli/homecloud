// Android only: uploads continue after leaving the browser
if (/Android/i.test(navigator.userAgent) && 'serviceWorker' in navigator
  && 'BackgroundFetchManager' in window) {
  navigator.serviceWorker.register('/sw.js');
  const normalUpload = upload;

  navigator.serviceWorker.onmessage = async (event) => {
    await run(load);
    say(event.data);
  };

  upload = async (files) => {
    if (!files.length) return;
    try {
      const folder = current;
      const registration = await navigator.serviceWorker.ready;
      const requests = files.map((file, i) => {
        const query = new URLSearchParams({ path: folder, name: file.name, size: file.size, i });
        return new Request(`/api/bg-upload?${query}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/x-homecloud-stream' },
          body: file,
        });
      });
      const job = await registration.backgroundFetch.fetch(`upload-${Date.now()}`, requests, {
        title: `Uploading ${files.length} file(s)`,
        icons: [{ src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
      });
      say('Uploading in the background. You can switch apps.');
      job.onprogress = () => {
        if (job.uploadTotal) say(`Uploading: ${Math.floor((job.uploaded / job.uploadTotal) * 100)}%`);
      };
    } catch (e) {
      console.warn('Background upload unavailable', e);
      normalUpload(files);
    }
  };
}