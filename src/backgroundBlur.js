export function startBackgroundBlur(video, canvas, onReady, onError) {
  let worker
  let frameId
  let videoTrack
  let stopped = false

  function stop() {
    if (stopped) return
    stopped = true
    clearTimeout(loadTimeout)
    if (frameId != null) video.cancelVideoFrameCallback(frameId)
    worker?.terminate()
    videoTrack?.stop()
  }

  function fail() {
    if (stopped) return
    stop()
    onError()
  }

  async function sendFrame() {
    try {
      const frame = await createImageBitmap(video)
      if (stopped) return frame.close()
      worker.postMessage(frame, [frame])
    } catch {
      fail()
    }
  }

  const loadTimeout = setTimeout(fail, 60000)
  if (!video.requestVideoFrameCallback || !canvas.captureStream || !window.OffscreenCanvas) {
    fail()
    return stop
  }

  const context = canvas.getContext('2d')
  try {
    worker = new Worker(new URL('./backgroundBlur.worker.js', import.meta.url), { type: 'module' })
  } catch {
    fail()
    return stop
  }
  worker.onerror = fail
  worker.onmessageerror = fail
  worker.onmessage = ({ data }) => {
    if (data === 'error') return fail()
    if (data !== 'ready') {
      try {
        if (canvas.width !== data.width || canvas.height !== data.height) {
          canvas.width = data.width
          canvas.height = data.height
        }
        context.drawImage(data, 0, 0)
        if (!videoTrack) {
          clearTimeout(loadTimeout)
          videoTrack = canvas.captureStream(30).getVideoTracks()[0]
          onReady(new MediaStream([videoTrack, ...video.srcObject.getAudioTracks()]))
        }
      } catch {
        return fail()
      } finally {
        data.close()
      }
    }
    // Pede o próximo quadro só quando o anterior estiver pronto, sem acumular atraso.
    frameId = video.requestVideoFrameCallback(sendFrame)
  }
  return stop
}
