import { h, nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import OnlinePlayer from '../../../src/client/components/OnlinePlayer.vue'
import TabPanel from '../../../src/client/components/release/TabPanel.vue'
import TabView from '../../../src/client/components/release/TabView.vue'
import { makeContext, provideContext } from '../helpers/context'

describe('OnlinePlayer', () => {
  it('waits for interaction and loads an iframe when activated', async () => {
    const wrapper = mount(OnlinePlayer, {
      props: {
        type: 'youtube',
        link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      },
      ...provideContext(makeContext()),
    })
    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(wrapper.find('.syn-online-player__activate').text()).toContain('YouTube')
    await wrapper.find('.syn-online-player__activate').trigger('click')
    const iframe = wrapper.find('iframe')
    expect(iframe.exists()).toBe(true)
    expect(iframe.attributes('src')).toBe(
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
    )
    expect(iframe.attributes('sandbox')).toContain('allow-scripts')
    expect(iframe.attributes('sandbox')).toContain('allow-same-origin')
    expect(iframe.attributes('sandbox')).not.toContain('allow-modals')
    expect(wrapper.find('.syn-online-player').attributes('data-state')).toBe(
      'loading',
    )
    expect(wrapper.find('.syn-online-player__loading').exists()).toBe(true)
    await iframe.trigger('load')
    expect(wrapper.find('.syn-online-player').attributes('data-state')).toBe(
      'ready',
    )
    expect(wrapper.find('.syn-online-player__loading').exists()).toBe(false)
  })

  it('auto-loads inside the active TabPanel and falls back on error', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const wrapper = mount(
      {
        render: () =>
          h(TabView, null, {
            default: () => [
              h(
                TabPanel,
                { label: 'Preview' },
                {
                  default: () =>
                    h(OnlinePlayer, {
                      type: 'spotify',
                      link: 'https://open.spotify.com/album/abc123',
                    }),
                },
              ),
              h(
                TabPanel,
                { label: 'Video' },
                {
                  default: () =>
                    h(OnlinePlayer, {
                      type: 'youtube',
                      link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
                    }),
                },
              ),
            ],
          }),
      },
      provideContext(makeContext()),
    )
    expect(wrapper.findAll('[role="tab"]')).toHaveLength(2)
    const iframes = wrapper.findAll('iframe')
    expect(iframes).toHaveLength(1)
    expect(iframes[0]!.attributes('src')).toBe(
      'https://open.spotify.com/embed/album/abc123',
    )

    await wrapper.findAll('[role="tab"]')[1]!.trigger('click')
    await nextTick()
    expect(wrapper.findAll('iframe')).toHaveLength(2)
    expect(wrapper.findAll('iframe')[1]!.attributes('src')).toContain('youtube.com')

    await wrapper.findAll('iframe')[0]!.trigger('error')
    expect(wrapper.text()).toContain('Spotify')
    expect(wrapper.find('.syn-online-player__failed a').attributes('href')).toBe(
      'https://open.spotify.com/album/abc123',
    )
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it('renders an audio element and marks it ready once playable', async () => {
    const wrapper = mount(OnlinePlayer, {
      props: { type: 'audio', link: '/media/track.mp3' },
      ...provideContext(makeContext()),
    })
    await wrapper.find('.syn-online-player__activate').trigger('click')
    const audio = wrapper.find('audio')
    expect(audio.attributes('src')).toBe('/media/track.mp3')
    expect(wrapper.find('.syn-online-player').attributes('data-state')).toBe(
      'loading',
    )
    await audio.trigger('canplay')
    expect(wrapper.find('.syn-online-player').attributes('data-state')).toBe(
      'ready',
    )
  })
})
