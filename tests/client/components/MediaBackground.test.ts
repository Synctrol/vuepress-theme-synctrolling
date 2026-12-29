import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import MediaBackground from '../../../src/client/components/MediaBackground.vue'

describe('MediaBackground', () => {
  it('resumes the global video when the only album overlay fails to load', async () => {
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined)
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {})

    const wrapper = mount(MediaBackground, {
      props: {
        background: { src: '/backdrop.mp4', kind: 'video' },
        globalBackground: { src: '/global.mp4', kind: 'video' },
        scrollVeil: true,
      },
    })

    expect(pause).toHaveBeenCalled()
    await wrapper.find('.syn-bg-overlay video').trigger('error')
    expect(wrapper.find('.syn-bg-overlay').exists()).toBe(false)
    expect(play).toHaveBeenCalled()

    wrapper.unmount()
    play.mockRestore()
    pause.mockRestore()
  })
})
