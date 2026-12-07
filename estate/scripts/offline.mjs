import {readFileSync, writeFileSync} from 'node:fs'

const readAsset = path => readFileSync(new URL('../dist/' + path.replace(/^\//, ''), import.meta.url), 'utf8')
const html = readAsset('index.html')
  .replace(/<link\s+rel="(?:manifest|icon|apple-touch-icon)"[^>]*>/g, '')
  .replace(/<script[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, path) =>
    '<script type="module">' + readAsset(path).replace(/<\/script/gi, '<\\/script') + '</script>')
  .replace(/<link[^>]*href="([^"]+\.css)"[^>]*>/g, (_, path) => '<style>' + readAsset(path) + '</style>')

writeFileSync(new URL('../Play-ESTATE-Web-App.html', import.meta.url), html)
