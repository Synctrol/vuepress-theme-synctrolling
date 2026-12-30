import { describe, expect, it } from 'vitest'
import { enMessages, zhMessages } from '../../src/shared/messages'
import type { LocaleMessages } from '../../src/shared/types'

const keys = Object.keys(enMessages) as Array<keyof LocaleMessages>

describe('default locale messages', () => {
  it('exports complete chinese and english catalogs with the same keys', () => {
    expect(Object.keys(zhMessages).sort()).toEqual(keys.sort())
    expect(keys).toHaveLength(Object.keys(zhMessages).length)
    expect(keys).toHaveLength(44)
  })

  it('uses the approved english translation-unavailable copy', () => {
    expect(enMessages.translationUnavailable).toBe(
      'This article is not yet available in English. Showing the original version.',
    )
  })

  it('includes the required content-facing chinese defaults', () => {
    expect(zhMessages.published).toBe('发布于')
    expect(zhMessages.updated).toBe('更新于')
    expect(zhMessages.album).toBe('专辑')
    expect(zhMessages.disc).toBe('第 {number} 碟')
    expect(zhMessages.track).toBe('第 {number} 曲')
    expect(zhMessages.giftDetails).toBe('封面')
    expect(zhMessages.gifts).toBe('周边')
    expect(zhMessages.giftItems).toBe('周边清单')
    expect(zhMessages.readMore).toBe('阅读更多')
    expect(zhMessages.emptyReleases).toBe('暂无作品')
    expect(zhMessages.emptyNews).toBe('暂无新闻')
    expect(zhMessages.notFoundTitle).toBe('页面不存在')
    expect(enMessages.notFoundTitle).toBe('PAGE NOT FOUND')
    expect(zhMessages.notFoundBackHome).toBe('返回首页')
    expect(enMessages.notFoundBackHome).toBe('BACK TO HOME')
    expect(zhMessages.credits).toBe('幕后')
    expect(enMessages.credits).toBe('Credits')
    expect(zhMessages.creditCopyright).toBe('版权')
    expect(enMessages.creditCopyright).toBe('Copyright')
    expect(zhMessages.creditReleaseDate).toBe('发行日期')
    expect(enMessages.creditReleaseDate).toBe('Release Date')
    expect(zhMessages.creditCatalogNumber).toBe('制品编号')
    expect(enMessages.creditCatalogNumber).toBe('Catalog Id')
    expect(zhMessages.creditIllustrator).toBe('插画')
    expect(zhMessages.creditDesigner).toBe('平面设计')
    expect(zhMessages.creditMastering).toBe('母带')
    expect(zhMessages.creditMix).toBe('混音')
    expect(zhMessages.creditWebDesign).toBe('网页设计')
    expect(zhMessages.creditProducer).toBe('制作人')
    expect(zhMessages.creditSpecialThanks).toBe('特别鸣谢')
    expect(zhMessages.navigationLoading).toBe('正在切换页面')
    expect(enMessages.navigationLoading).toBe('Loading page')
    expect(zhMessages.navigationFailed).toBe('页面加载失败')
    expect(enMessages.navigationFailed).toBe('Page failed to load')
  })

  it('drops retired audio, theme, platform and legacy messages', () => {
    for (const key of [
      'returnToReleases',
      'authors',
      'tracklist',
      'light',
      'dark',
      'auto',
      'themeModeAnnouncement',
      'soundOn',
      'soundOff',
      'musicOn',
      'musicOff',
      'platformLinks',
      'previewSectionTitle',
    ]) {
      expect(key in zhMessages).toBe(false)
      expect(key in enMessages).toBe(false)
    }
  })
})
