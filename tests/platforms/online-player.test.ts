import { describe, expect, it } from 'vitest'
import {
  collectCspFromOnlinePlayers,
  resolveOnlinePlayer,
  scanOnlinePlayers,
} from '../../src/platforms/online-player'
import { compileMarkdownToRenderUnits } from '../../src/compiler/content/markdown-to-render-units'
import { isDiagnosticError } from '../../src/compiler/diagnostics'

describe('resolveOnlinePlayer', () => {
  it('resolves each built-in player type to an embed or audio source', () => {
    expect(
      resolveOnlinePlayer('youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    ).toMatchObject({
      mode: 'iframe',
      src: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      cspOrigins: ['https://www.youtube.com'],
      title: 'YouTube',
      fallbackUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    })
    expect(
      resolveOnlinePlayer('youtube', 'https://youtu.be/dQw4w9WgXcQ', 'Video'),
    ).toMatchObject({ title: 'Video' })

    expect(
      resolveOnlinePlayer(
        'bilibili',
        'https://www.bilibili.com/video/BV1TAjT6GEvH/',
      ),
    ).toMatchObject({
      src: expect.stringContaining('player.bilibili.com/player.html?bvid=BV1TAjT6GEvH'),
      cspOrigins: ['https://player.bilibili.com'],
    })

    expect(
      resolveOnlinePlayer('spotify', 'https://open.spotify.com/album/6sTGvo4ElkLW573RbrH5Yk'),
    ).toMatchObject({
      src: 'https://open.spotify.com/embed/album/6sTGvo4ElkLW573RbrH5Yk',
      cspOrigins: ['https://open.spotify.com'],
    })
    expect(resolveOnlinePlayer('spotify', 'spotify:track:abc123')).toMatchObject({
      src: 'https://open.spotify.com/embed/track/abc123',
    })

    expect(
      resolveOnlinePlayer('soundcloud', 'https://soundcloud.com/artist/track'),
    ).toMatchObject({
      src: expect.stringContaining('w.soundcloud.com/player/?url='),
      cspOrigins: ['https://w.soundcloud.com'],
    })

    expect(
      resolveOnlinePlayer('netease', 'https://music.163.com/#/album?id=368479005'),
    ).toMatchObject({
      src: 'https://music.163.com/outchain/player?type=1&id=368479005&auto=0',
      cspOrigins: ['https://music.163.com'],
    })

    expect(
      resolveOnlinePlayer('apple_music', 'https://music.apple.com/hk/album/x/6780620464'),
    ).toMatchObject({
      src: 'https://embed.music.apple.com/hk/album/x/6780620464',
      cspOrigins: ['https://embed.music.apple.com'],
    })
    expect(
      resolveOnlinePlayer(
        'apple_music',
        'HTTPS://MUSIC.APPLE.COM/us/album/x/6780620464?i=123',
      ),
    ).toMatchObject({
      src: 'https://embed.music.apple.com/us/album/x/6780620464?i=123',
    })

    expect(resolveOnlinePlayer('audio', 'https://cdn.example.com/a.mp3')).toMatchObject({
      mode: 'audio',
      src: 'https://cdn.example.com/a.mp3',
      cspOrigins: ['https://cdn.example.com'],
    })
    expect(resolveOnlinePlayer('audio', '/media/a.mp3')).toMatchObject({
      mode: 'audio',
      src: '/media/a.mp3',
      cspOrigins: ["'self'"],
    })
  })

  it('rejects retired link/taobao types, missing links and invalid hosts', () => {
    expect(() => resolveOnlinePlayer('link', 'https://example.com')).toThrow(
      /unsupported OnlinePlayer type "link"/,
    )
    expect(() => resolveOnlinePlayer('taobao', 'https://item.taobao.com/x')).toThrow(
      /unsupported OnlinePlayer type "taobao"/,
    )
    expect(() => resolveOnlinePlayer('youtube', '')).toThrow(/requires a non-empty link/)
    expect(() => resolveOnlinePlayer('youtube', 'https://example.com/watch?v=x')).toThrow(
      /YouTube video URL/,
    )
    expect(() => resolveOnlinePlayer('soundcloud', 'https://example.com/a')).toThrow(
      /soundcloud\.com/,
    )
  })
})

describe('scanOnlinePlayers', () => {
  it('collects deduplicated usages from nested render units', () => {
    const units = compileMarkdownToRenderUnits(`
<OnlinePlayer type="youtube" link="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />

<TabView>
<TabPanel label="Listen">
<OnlinePlayer type="spotify" link="https://open.spotify.com/album/abc" label="Spotify" />
<OnlinePlayer type="youtube" link="https://youtu.be/dQw4w9WgXcQ" />
</TabPanel>
</TabView>
`)
    expect(scanOnlinePlayers(units, '/content/demo.md')).toEqual([
      {
        type: 'youtube',
        link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      },
      {
        type: 'spotify',
        link: 'https://open.spotify.com/album/abc',
        label: 'Spotify',
      },
      {
        type: 'youtube',
        link: 'https://youtu.be/dQw4w9WgXcQ',
      },
    ])
  })

  it('emits an INVALID_ONLINE_PLAYER diagnostic for bad props', () => {
    const units = compileMarkdownToRenderUnits(
      '<OnlinePlayer type="link" link="https://example.com" />',
    )
    try {
      scanOnlinePlayers(units, '/content/demo.md')
      expect.unreachable('should have thrown')
    } catch (error) {
      expect(isDiagnosticError(error)).toBe(true)
      if (isDiagnosticError(error)) {
        expect(error.diagnostics[0]).toMatchObject({
          code: 'INVALID_ONLINE_PLAYER',
          path: '/content/demo.md',
        })
      }
    }
  })

  it('collects CSP directives from usages', () => {
    const units = compileMarkdownToRenderUnits(`
<OnlinePlayer type="youtube" link="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />
<OnlinePlayer type="netease" link="https://music.163.com/#/album?id=368479005" />
<OnlinePlayer type="audio" link="https://cdn.example.com/a.mp3" />
<OnlinePlayer type="audio" link="/media/b.mp3" />
`)
    const usages = scanOnlinePlayers(units)
    expect(collectCspFromOnlinePlayers(usages)).toEqual({
      'frame-src': ['https://www.youtube.com', 'https://music.163.com'],
      'media-src': ['https://cdn.example.com', "'self'"],
      'connect-src': [],
    })
  })
})
