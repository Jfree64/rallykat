import s from './docs.module.css'

/**
 * Put this first on a docs page. After a navigation, Next.js only scrolls up if the new page's
 * first element is out of view, which can leave the title under the fixed header. This one sits
 * at the very top of the document, so it's out of view as soon as anything has scrolled.
 */
export default function ScrollTop() {
  return <div className={s.scrollTop} aria-hidden="true" />
}
