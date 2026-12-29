import Image from 'next/image'
import { PortableText, type PortableTextComponents } from 'next-sanity'
import type { DocBody as Body, DocImage } from '../lib/docs'
import s from './docs.module.css'

const components: PortableTextComponents = {
  types: {
    image: ({ value: image }: { value: DocImage }) =>
      image.url && image.width && image.height ? (
        <figure>
          <Image
            src={image.url}
            alt={image.alt ?? ''}
            width={image.width}
            height={image.height}
            sizes="(min-width: 640px) 640px, 100vw"
          />
          {image.caption && <figcaption>{image.caption}</figcaption>}
        </figure>
      ) : null,
  },
}

export default function DocBody({ value }: { value: Body }) {
  return (
    <div className={s.body}>
      <PortableText value={value} components={components} />
    </div>
  )
}
