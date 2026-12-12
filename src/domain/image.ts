import { createId, type FloorColor, type Tile } from '../types'

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '')
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ]
}

export function quantizePixels(pixels: Uint8ClampedArray, colors: FloorColor[]): string[] {
  const palette = colors.map((color) => ({ id: color.id, rgb: hexToRgb(color.hex) }))
  const result: string[] = []
  for (let index = 0; index < pixels.length; index += 4) {
    let nearest = palette[0]
    let nearestDistance = Number.POSITIVE_INFINITY
    for (const color of palette) {
      const distance =
        (pixels[index] - color.rgb[0]) ** 2 +
        (pixels[index + 1] - color.rgb[1]) ** 2 +
        (pixels[index + 2] - color.rgb[2]) ** 2
      if (distance < nearestDistance) {
        nearest = color
        nearestDistance = distance
      }
    }
    result.push(nearest.id)
  }
  return result
}

export function colorGridToTiles(grid: string[][], colors: FloorColor[]): Tile[] {
  const tiles: Tile[] = []
  for (let row = 0; row < grid.length; row += 1) {
    for (let col = 0; col < grid[row].length; col += 1) {
      const colorId = grid[row][col]
      if (!colors.some((color) => color.id === colorId)) continue
      tiles.push({ id: createId('tile'), col, row, colorId })
    }
  }
  return tiles
}

export function imageToColorGrid(
  image: HTMLImageElement,
  cols: number,
  rows: number,
  colors: FloorColor[],
): string[][] {
  const canvas = document.createElement('canvas')
  canvas.width = cols
  canvas.height = rows
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器无法处理图片')
  context.fillStyle = '#FFFFFF'
  context.fillRect(0, 0, cols, rows)
  context.drawImage(image, 0, 0, cols, rows)
  const data = context.getImageData(0, 0, cols, rows).data
  const colorIds = quantizePixels(data, colors)
  return Array.from({ length: rows }, (_, row) => colorIds.slice(row * cols, (row + 1) * cols))
}

export function loadImageFile(file: File): Promise<HTMLImageElement> {
  if (file.size > 20 * 1024 * 1024) return Promise.reject(new Error('图片不能超过 20MB'))
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    return Promise.reject(new Error('仅支持 PNG、JPG 和 WebP 图片'))
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片读取失败，请换一张图片'))
    }
    image.src = url
  })
}
