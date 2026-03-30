const esbuild = require('esbuild')
const { resolve } = require('path')
const { builtinModules } = require('module')

const isDev = process.argv.includes('--dev')

async function build() {
  try {
    const define = {}
    
    if (isDev) {
      define['process.env.VITE_DEV_SERVER_URL'] = '"http://localhost:5173"'
    }
    
    await esbuild.build({
      entryPoints: [resolve(__dirname, '../electron/main.ts')],
      bundle: true,
      platform: 'node',
      target: 'node18',
      outfile: resolve(__dirname, '../dist-electron/main.js'),
      external: ['electron', 'electron-store', ...builtinModules],
      format: 'cjs',
      sourcemap: true,
      define
    })
    
    await esbuild.build({
      entryPoints: [resolve(__dirname, '../electron/preload.ts')],
      bundle: true,
      platform: 'node',
      target: 'node18',
      outfile: resolve(__dirname, '../dist-electron/preload.js'),
      external: ['electron', ...builtinModules],
      format: 'cjs',
      sourcemap: true
    })
    
    console.log('Electron build completed!')
  } catch (error) {
    console.error('Build failed:', error)
    process.exit(1)
  }
}

build()
