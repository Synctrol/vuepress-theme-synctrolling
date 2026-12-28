export { enMessages, zhMessages } from '../../src/shared/messages'

import type { AlbumBook } from '../../src/shared/types'

export function albumBook(overrides: Partial<AlbumBook> = {}): AlbumBook {
  return {
    title: { zh: '第一张专辑', en: 'First Album' },
    copyright: '© 2026 Synctrol',
    album: {
      discs: [
        {
          title: { zh: '第一碟', en: 'Disc One' },
          tracks: [
            {
              title: { zh: '第一曲', en: 'Track One' },
              artists: ['Synctrol'],
              duration: 272,
            },
            {
              title: { zh: '第二曲', en: 'Track Two' },
              artists: ['Synctrol'],
              duration: 61,
            },
          ],
        },
      ],
      ...overrides.album,
    },
    ...overrides,
    type: 'album',
  }
}
