import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'

const root = resolve(import.meta.dirname, '..', '..')

const FORBIDDEN_MODULE_PATTERNS = [
  /node_modules[\\/]markdown-it/,
  /node_modules[\\/]linkify-it/,
  /node_modules[\\/]yaml/,
  /node_modules[\\/]uc\.micro/,
  /node_modules[\\/]mdurl/,
  /node_modules[\\/]sharp/,
  /src[\\/]compiler[\\/]/,
  /src[\\/]platforms[\\/]/,
  /^(?:node:)?(?:fs|path|os|url|crypto|http|https|stream|zlib|util|events|child_process)(?:\/|$)/,
]

const VIRTUAL_ENTRY = 'virtual:synctrol-client-bundle-entry'
const RESOLVED_ENTRY = `\0${VIRTUAL_ENTRY}`

describe('client production bundle graph', () => {
  it('bundles client modules without markdown-it, compiler, yaml or node builtins', async () => {
    const result = await build({
      root,
      configFile: false,
      logLevel: 'silent',
      define: {
        __SYNCTROL_THEME_OPTIONS__: '{}',
        __VUEPRESS_DEV__: 'false',
        __VUEPRESS_SSR__: 'false',
      },
      plugins: [
        vue(),
        {
          name: 'synctrol-virtual-entry',
          resolveId(id) {
            if (id === VIRTUAL_ENTRY) return RESOLVED_ENTRY
          },
          load(id) {
            if (id !== RESOLVED_ENTRY) return
            return [
              `import ${JSON.stringify(resolve(root, 'src/client/config.ts'))}`,
              `import ${JSON.stringify(resolve(root, 'src/client/index.ts'))}`,
              `import ${JSON.stringify(resolve(root, 'src/client/components/OnlinePlayer.vue'))}`,
            ].join('\n')
          },
        },
      ],
      build: {
        write: false,
        minify: false,
        target: 'es2022',
        cssCodeSplit: false,
        rollupOptions: {
          input: VIRTUAL_ENTRY,
          external: [/^(?:vue|vue-router|vuepress(?:\/.*)?|@vuepress\/.*)$/],
          output: { format: 'es' },
        },
      },
    })

    const outputs = Array.isArray(result) ? result : [result]
    const modules = new Set<string>()
    for (const output of outputs) {
      if (!('output' in output)) continue
      for (const item of output.output) {
        if (item.type === 'chunk') {
          for (const id of Object.keys(item.modules)) modules.add(id)
        }
      }
    }
    expect(
      [...modules].some((id) => id.endsWith('OnlinePlayer.vue')),
      'OnlinePlayer.vue should be in the client bundle graph',
    ).toBe(true)
    const violations = [...modules].filter((id) =>
      FORBIDDEN_MODULE_PATTERNS.some((pattern) => pattern.test(id)),
    )
    expect(violations).toEqual([])
  }, 30_000)
})
