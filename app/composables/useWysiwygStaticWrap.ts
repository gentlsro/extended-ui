/**
 * Nuxt inlines this callback in the server response, before the editor loads.
 * Only browser APIs are available here. Changes stay inside the static v-html.
 */
export function useWysiwygStaticWrap() {
  onPrehydrate(root => {
    const images = root.querySelectorAll<HTMLElement>('.is-static .wysiwyg-static-image[data-free-x]')

    for (const image of images) {
      const block = image.parentElement
      if (!block || !block.matches('p, h1, h2, h3, h4, h5, h6')) {
        continue
      }

      // The live editor aligns the image to the first text rect. Its inset
      // depends on the system font, even with an explicit line-height.
      const range = document.createRange()
      if (image === block.firstChild && image.nextSibling) {
        image.style.display = 'none'
        range.selectNodeContents(block)
        const first = range.getClientRects()[0]
        if (first) {
          image.style.marginTop = `${first.top - block.getBoundingClientRect().top}px`
        }
        image.style.display = ''
      }

      const bounds = block.getBoundingClientRect()
      const box = image.getBoundingClientRect()
      const left = box.left - 8
      const right = box.right + 8
      const fitsLeft = left - bounds.left >= 120
      const fitsRight = bounds.right - right >= 120

      // As in freeWrap, keep narrow slivers clear of text. One usable side
      // already has the right layout from the server's inset float.
      if (!fitsLeft && !fitsRight && image === block.firstChild) {
        image.style.float = 'none'
        image.style.display = 'block'
        image.style.margin = '0 0 8px'
        image.style.marginLeft = `${box.left - bounds.left}px`
        image.style.transform = `translateY(${box.top - bounds.top}px)`
      }

      if (!fitsLeft || !fitsRight || !box.height || image !== block.firstChild
        || block.querySelectorAll('.wysiwyg-static-image').length > 1) {
        continue
      }

      // Keep the float for clearance, replacing its one-sided exclusion with
      // a gap before the first word that reaches the image on each line.
      image.style.shapeOutside = 'inset(100% 0 0 0)'
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
      walker.currentNode = image
      const gaps: HTMLElement[] = []
      let line = -Infinity

      for (let text = walker.nextNode(); text instanceof Text && line < box.height; text = walker.nextNode()) {
        for (const word of text.data.matchAll(/\S+\s*/g)) {
          range.setStart(text, word.index)
          range.setEnd(text, word.index + word[0].length)
          const rect = range.getBoundingClientRect()
          const top = rect.top - image.getBoundingClientRect().top

          if (top >= box.height) {
            line = top
            break
          }

          if (top < line || rect.right < left - 1 || rect.left >= right) {
            continue
          }

          const gap = document.createElement('span')
          gap.className = 'wysiwyg-free-gap'
          gap.style.width = `${Math.ceil(right - rect.left)}px`
          line = top + rect.height / 2
          range.collapse(true)
          range.insertNode(gap)
          gaps.push(gap)
          break
        }
      }

      // If the image reaches into another paragraph, preserve the native float
      // so subsequent blocks cannot run underneath it before the editor mounts.
      if (block.getBoundingClientRect().bottom < image.getBoundingClientRect().bottom) {
        image.style.shapeOutside = ''
        gaps.forEach(gap => gap.remove())
      } else {
        // A contained float needs no extra clearance. Its bottom margin
        // would otherwise push the next paragraph's float below its text.
        image.style.marginBottom = '0'
      }
    }
  })
}
