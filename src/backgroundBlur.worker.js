import { ImageSegmenter } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url'
import modelAssetPath from './selfie_segmenter_landscape.tflite?url'

// Só a segmentação e o desfoque usam a resolução do modelo.
const width = 256
const height = 144
const input = new OffscreenCanvas(width, height).getContext('2d')
const mask = input.createImageData(width, height)
const thumbnail = new OffscreenCanvas(width / 8, height / 8).getContext('2d')
thumbnail.imageSmoothingQuality = 'high'
const background = new OffscreenCanvas(width, height).getContext('2d')
const output = new OffscreenCanvas(1, 1).getContext('2d')

function render(frame, segmenter) {
  const w = frame.width
  const h = frame.height
  if (output.canvas.width !== w || output.canvas.height !== h) {
    output.canvas.width = w
    output.canvas.height = h
  }

  input.drawImage(frame, 0, 0, width, height)
  segmenter.segmentForVideo(input.canvas, performance.now(), ({ confidenceMasks }) => {
    const person = confidenceMasks[0].getAsFloat32Array()
    // A transição gradual entre 20% e 80% suaviza o contorno.
    for (let i = 0; i < person.length; i++) {
      mask.data[i * 4 + 3] = (person[i] - 0.2) * (255 / 0.6)
    }
  })

  // A miniatura cobre as bordas transparentes do filtro e desfoca o fundo
  // por redução de resolução nos navegadores sem suporte a Canvas 2D filter.
  thumbnail.drawImage(input.canvas, 0, 0, thumbnail.canvas.width, thumbnail.canvas.height)
  background.drawImage(thumbnail.canvas, 0, 0, width, height)
  if ('filter' in background) {
    background.filter = 'blur(3px)'
    background.drawImage(input.canvas, 0, 0)
    background.filter = 'none'
  }

  // Recorta a pessoa do quadro original e coloca o cenário por trás.
  input.putImageData(mask, 0, 0)
  output.globalCompositeOperation = 'copy'
  output.drawImage(input.canvas, 0, 0, w, h)
  output.globalCompositeOperation = 'source-in'
  output.drawImage(frame, 0, 0)
  output.globalCompositeOperation = 'destination-over'
  output.drawImage(background.canvas, 0, 0, w, h)
  return output.canvas.transferToImageBitmap()
}

async function init() {
  const segmenter = await ImageSegmenter.createFromOptions(
    { wasmLoaderPath, wasmBinaryPath },
    { baseOptions: { modelAssetPath }, runningMode: 'VIDEO' },
  )
  self.onmessage = ({ data: frame }) => {
    try {
      const result = render(frame, segmenter)
      self.postMessage(result, [result])
    } finally {
      frame.close()
    }
  }
  self.postMessage('ready')
}

init().catch(() => self.postMessage('error'))
