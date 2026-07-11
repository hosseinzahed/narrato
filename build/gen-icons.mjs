import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import png2icons from 'png2icons'

const buildDir = dirname(fileURLToPath(import.meta.url))
const svgPath = join(buildDir, 'icon.svg')
const pngPath = join(buildDir, 'icon.png')
const icoPath = join(buildDir, 'icon.ico')
const icnsPath = join(buildDir, 'icon.icns')

await sharp(svgPath).resize(1024, 1024).png().toFile(pngPath)

const png = await readFile(pngPath)
const ico = png2icons.createICO(png, png2icons.BICUBIC2, 0, false, true)
const icns = png2icons.createICNS(png, png2icons.BICUBIC2, 0)

if (!ico) throw new Error('Failed to create Windows ICO')
if (!icns) throw new Error('Failed to create macOS ICNS')

await writeFile(icoPath, ico)
await writeFile(icnsPath, icns)

console.log(`Wrote ${pngPath}`)
console.log(`Wrote ${icoPath}`)
console.log(`Wrote ${icnsPath}`)
