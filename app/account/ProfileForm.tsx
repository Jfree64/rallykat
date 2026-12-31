'use client'

import Link from 'next/link'
import {
  startTransition,
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react'
import Fit from '../components/acid/Fit'
import LiquidPattern from '../components/acid/LiquidPattern'
import f from '../components/Form/form.module.css'
import BikeBuilder from '../components/ProfileEditor/BikeBuilder'
import ColorField from '../components/ProfileEditor/ColorField'
import EmojiPicker from '../components/ProfileEditor/EmojiPicker'
import GearField from '../components/ProfileEditor/GearField'
import ImageUpload, { type ImageKind } from '../components/ProfileEditor/ImageUpload'
import ProfilePreview from '../components/ProfileEditor/ProfilePreview'
import RacingStylePicker from '../components/ProfileEditor/RacingStylePicker'
import UsernameField from '../components/ProfileEditor/UsernameField'
import { riderColorVars } from '../components/ProfileEditor/riderColor'
import {
  DEFAULT_PROFILE_COLOR,
  EDITABLE_PROFILE_FIELDS,
  profileImageUrl,
  type EditableProfileField,
  type Profile,
  type ProfileFormErrors,
} from '../lib/profile'
import { PROFILE_UPDATED_EVENT } from '../lib/profileImage'
import { updateProfile, type ProfileFormState } from './actions'
import s from './page.module.css'

type Values = Record<EditableProfileField, string>

const ID = 'profile'
const BIO_MAX = 300

// On wider screens a sidebar shows one section at a time. Phones show them all in one page.
// Either way it's a single form, so they save together.
const SECTIONS = [
  { id: 'basics', title: 'Basics' },
  { id: 'avatar', title: 'Avatar' },
  { id: 'style', title: 'Style' },
  { id: 'about', title: 'About' },
  { id: 'bike', title: 'Bike' },
  { id: 'bike-builder', title: 'Bike builder' },
] as const

type SectionId = (typeof SECTIONS)[number]['id']

function sectionOf(field: EditableProfileField): SectionId {
  switch (field) {
    case 'username':
    case 'display_name':
    case 'nickname':
    case 'race_number':
      return 'basics'
    case 'avatar_path':
    case 'emoji':
      return 'avatar'
    case 'color':
    case 'racing_style':
      return 'style'
    case 'bio':
    case 'hometown':
    case 'instagram':
      return 'about'
    case 'bike_brand':
    case 'bike_name':
    case 'bike_path':
    case 'gear_chainring':
    case 'gear_cog':
      return 'bike'
    default:
      return 'bike-builder'
  }
}

const firstError = (errors: ProfileFormErrors) => EDITABLE_PROFILE_FIELDS.find((k) => errors[k])

function toValues(p: Profile | null): Values {
  return {
    username: p?.username ?? '',
    display_name: p?.display_name ?? '',
    nickname: p?.nickname ?? '',
    race_number: p?.race_number ?? '',
    bio: p?.bio ?? '',
    emoji: p?.emoji ?? '',
    color: p?.color ?? DEFAULT_PROFILE_COLOR,
    racing_style: p?.racing_style ?? '',
    bike_brand: p?.bike_brand ?? '',
    bike_name: p?.bike_name ?? '',
    hometown: p?.hometown ?? '',
    instagram: p?.instagram ?? '',
    avatar_path: p?.avatar_path ?? '',
    bike_path: p?.bike_path ?? '',
    bike_type: p?.bike_type ?? '',
    bike_bars: p?.bike_bars ?? '',
    bike_wheels: p?.bike_wheels ?? '',
    bike_hardware: p?.bike_hardware ?? '',
    bike_frame_color: p?.bike_frame_color ?? '',
    bike_fork_color: p?.bike_fork_color ?? '',
    bike_bars_color: p?.bike_bars_color ?? '',
    bike_accent_color: p?.bike_accent_color ?? '',
    bike_rims_color: p?.bike_rims_color ?? '',
    bike_glow_color: p?.bike_glow_color ?? '',
    bike_logo: p?.bike_logo ?? '',
    gear_chainring: p?.gear_chainring?.toString() ?? '',
    gear_cog: p?.gear_cog?.toString() ?? '',
  }
}

const sameValues = (a: Values, b: Values) => EDITABLE_PROFILE_FIELDS.every((k) => a[k] === b[k])

// Element to focus for each field when the server rejects it.
function focusTarget(form: HTMLFormElement, field: EditableProfileField): HTMLElement | null {
  switch (field) {
    case 'emoji':
      return form.querySelector(`#${ID}-emoji-custom`)
    case 'color':
      return form.querySelector(`#${ID}-color-hex`)
    case 'racing_style':
    case 'bike_type':
    case 'bike_bars':
    case 'bike_wheels':
    case 'bike_hardware':
      return form.querySelector(`input[name="${field}"]:checked`) ?? form.querySelector(`input[name="${field}"]`)
    case 'bike_frame_color':
    case 'bike_fork_color':
    case 'bike_bars_color':
    case 'bike_accent_color':
    case 'bike_rims_color':
    case 'bike_glow_color':
      return form.querySelector('input[name="bike_part"]:checked')
    case 'bike_logo':
      return form.querySelector(`#${ID}-bike_logo`)
    case 'avatar_path':
      return form.querySelector(`#${ID}-avatar`)
    case 'bike_path':
      return form.querySelector(`#${ID}-bike`)
    default:
      return form.querySelector(`#${ID}-${field}`)
  }
}

type Props = {
  profile: Profile | null
  userId: string
}

export default function ProfileForm({ profile, userId }: Props) {
  const [state, formAction, pending] = useActionState<ProfileFormState, FormData>(updateProfile, {
    status: 'idle',
  })
  const [saved, setSaved] = useState<Profile | null>(profile)
  const [values, setValues] = useState<Values>(() =>
    state.status === 'error' && state.values ? state.values : toValues(profile),
  )
  const [errors, setErrors] = useState<ProfileFormErrors>(state.status === 'error' ? state.errors : {})
  const [imageUrls, setImageUrls] = useState<Record<ImageKind, string | null>>(() => ({
    avatar: profileImageUrl(values.avatar_path),
    bike: profileImageUrl(values.bike_path),
  }))
  const [uploading, setUploading] = useState<Record<ImageKind, boolean>>({ avatar: false, bike: false })
  const [handledState, setHandledState] = useState(state)
  const [submitted, setSubmitted] = useState<Values | null>(null)
  const [section, setSection] = useState<SectionId>('basics')
  const editorRef = useRef<HTMLDivElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const bannerRef = useRef<HTMLDivElement>(null)

  // Apply each new action result once.
  if (state !== handledState) {
    setHandledState(state)
    if (state.status === 'success') {
      setSaved(state.profile)
      setErrors({})
      // Show the server-normalised values, unless the user kept typing meanwhile.
      if (submitted === values) setValues(toValues(state.profile))
    } else if (state.status === 'error') {
      setErrors(state.errors)
      // Open the section with the first problem. The effect below then focuses it.
      const field = firstError(state.errors)
      if (field) setSection(sectionOf(field))
    }
  }

  // The URL's hash keeps the section across refreshes and makes it linkable (/account#bike).
  useEffect(() => {
    const readHash = () => {
      const match = SECTIONS.find(({ id }) => `#${id}` === window.location.hash)
      if (match) setSection(match.id)
    }
    readHash()
    window.addEventListener('hashchange', readHash)
    return () => window.removeEventListener('hashchange', readHash)
  }, [])

  function openSection(e: MouseEvent, id: SectionId) {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return // Opening in a new tab or window.
    e.preventDefault()
    setSection(id)
    // Replaced, not pushed, so Back leaves the editor instead of stepping through sections.
    window.history.replaceState(null, '', `#${id}`)
    const editor = editorRef.current
    if (editor && editor.getBoundingClientRect().top < 0) editor.scrollIntoView()
  }

  // Let the nav chip pick up a new avatar/emoji right away.
  useEffect(() => {
    if (state.status === 'success') window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT))
  }, [state])

  // Send focus to the first problem so it's not lost below the fold.
  useEffect(() => {
    if (state.status !== 'error' || !formRef.current) return
    const field = firstError(state.errors)
    const target = field ? focusTarget(formRef.current, field) : bannerRef.current
    target?.focus()
  }, [state])

  const onboarding = !saved?.username
  const dirty = !sameValues(values, toValues(saved))
  const isUploading = uploading.avatar || uploading.bike

  function set(field: EditableProfileField, value: string) {
    setValues((prev) => ({ ...prev, [field]: value }))
    if (errors[field] || errors.form) {
      setErrors((prev) => ({ ...prev, [field]: undefined, form: undefined }))
    }
  }

  const setImage = (kind: ImageKind) => (path: string, url: string | null) => {
    set(`${kind}_path`, path)
    setImageUrls((prev) => ({ ...prev, [kind]: url }))
  }

  const onAvatarBusy = useCallback(
    (busy: boolean) => setUploading((u) => (u.avatar === busy ? u : { ...u, avatar: busy })),
    [],
  )
  const onBikeBusy = useCallback(
    (busy: boolean) => setUploading((u) => (u.bike === busy ? u : { ...u, bike: busy })),
    [],
  )

  // Submit manually rather than via the form's action so React doesn't reset
  // the fields afterwards; `action` stays as the no-JS fallback.
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending || isUploading) return
    const formData = new FormData(e.currentTarget)
    setSubmitted(values)
    startTransition(() => formAction(formData))
  }

  const fieldErrors = EDITABLE_PROFILE_FIELDS.filter((k) => errors[k])
  const showSuccess = state.status === 'success' && !dirty && !pending
  const bioCount = values.bio.length

  let saveStatus = ''
  if (pending) saveStatus = 'Saving…'
  else if (isUploading) saveStatus = 'Uploading photo…'
  else if (dirty) saveStatus = 'Unsaved changes'
  else if (showSuccess) saveStatus = 'Saved'

  return (
    <div ref={editorRef} className={s.editor} style={riderColorVars(values.color)}>
      <form ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate>
        <div className={s.columns}>
          <nav className={s.sections} aria-label="Profile sections">
            <div className={s.tabs}>
              {SECTIONS.map(({ id, title }) => (
                <a
                  key={id}
                  href={`#${id}`}
                  className={s.tab}
                  aria-current={section === id || undefined}
                  onClick={(e) => openSection(e, id)}
                >
                  <Fit className={s.tabName} wide={5} narrow={5}>
                    {title}
                  </Fit>
                  {fieldErrors.some((field) => sectionOf(field) === id) && (
                    <span className={s.tabError}>
                      <span aria-hidden="true">!</span>
                      <span className={f.srOnly}> (needs fixing)</span>
                    </span>
                  )}
                </a>
              ))}
            </div>
          </nav>

          <div className={s.bench}>
            <Section title="Basics" current={section === 'basics'}>
              <UsernameField
                id={`${ID}-username`}
                value={values.username}
                onChange={(v) => set('username', v)}
                userId={userId}
                savedUsername={saved?.username ?? null}
                error={errors.username}
                required
              />
              <TextField
                field="display_name"
                label="Name"
                value={values.display_name}
                onChange={set}
                error={errors.display_name}
                maxLength={50}
                autoComplete="name"
                required
                half
              />
              <TextField
                field="nickname"
                label="Nickname"
                value={values.nickname}
                onChange={set}
                error={errors.nickname}
                maxLength={30}
                half
              />
              <TextField
                field="race_number"
                label="Race number"
                value={values.race_number}
                onChange={set}
                error={errors.race_number}
                hint="Goes on your rider card. Up to 3 digits."
                maxLength={3}
                inputMode="numeric"
                autoComplete="off"
              />
            </Section>

            <Section title="Avatar" current={section === 'avatar'}>
              <ImageUpload
                id={`${ID}-avatar`}
                className={s.half}
                kind="avatar"
                label="Profile photo"
                userId={userId}
                value={values.avatar_path}
                src={imageUrls.avatar}
                savedPath={saved?.avatar_path ?? null}
                onChange={setImage('avatar')}
                onBusyChange={onAvatarBusy}
                disabled={pending}
                error={errors.avatar_path}
              />
              <EmojiPicker
                id={`${ID}-emoji`}
                className={s.half}
                value={values.emoji}
                onChange={(v) => set('emoji', v)}
                error={errors.emoji}
              />
            </Section>

            <Section title="Style" current={section === 'style'}>
              <ColorField
                id={`${ID}-color`}
                value={values.color}
                onChange={(v) => set('color', v)}
                error={errors.color}
              />
              <RacingStylePicker
                id={`${ID}-racing_style`}
                value={values.racing_style}
                onChange={(v) => set('racing_style', v)}
                error={errors.racing_style}
              />
            </Section>

            <Section title="About" current={section === 'about'}>
              <div className={`${f.field} ${f.cell}`}>
                <label className={f.label} htmlFor={`${ID}-bio`}>
                  Bio <span className={f.optional}>(optional)</span>
                </label>
                <textarea
                  id={`${ID}-bio`}
                  name="bio"
                  className={f.textarea}
                  value={values.bio}
                  onChange={(e) => set('bio', e.target.value)}
                  maxLength={BIO_MAX}
                  rows={5}
                  aria-invalid={Boolean(errors.bio) || undefined}
                  aria-describedby={[`${ID}-bio-count`, errors.bio && `${ID}-bio-error`].filter(Boolean).join(' ')}
                />
                <p
                  id={`${ID}-bio-count`}
                  className={`${f.hint} ${s.counter} ${bioCount >= BIO_MAX - 20 ? s.counterWarn : ''}`}
                  aria-live={bioCount >= BIO_MAX - 20 ? 'polite' : 'off'}
                >
                  {bioCount}/{BIO_MAX}
                </p>
                {errors.bio && (
                  <p id={`${ID}-bio-error`} className={f.error}>
                    {errors.bio}
                  </p>
                )}
              </div>
              <TextField
                field="hometown"
                label="Hometown"
                value={values.hometown}
                onChange={set}
                error={errors.hometown}
                maxLength={60}
                autoComplete="address-level2"
                placeholder="Brooklyn, NY"
                half
              />
              <TextField
                field="instagram"
                label="Instagram"
                value={values.instagram}
                onChange={set}
                error={errors.instagram}
                hint="If we have your Instagram from past races, your results get added to your profile."
                maxLength={100}
                placeholder="@yourhandle"
                autoCapitalize="none"
                spellCheck={false}
                half
              />
            </Section>

            <Section title="Bike" current={section === 'bike'}>
              <TextField
                field="bike_brand"
                label="Brand"
                value={values.bike_brand}
                onChange={set}
                error={errors.bike_brand}
                maxLength={40}
                half
              />
              <TextField
                field="bike_name"
                label="Model"
                value={values.bike_name}
                onChange={set}
                error={errors.bike_name}
                maxLength={60}
                half
              />
              <GearField id={ID} values={values} onChange={set} errors={errors} />
              <ImageUpload
                id={`${ID}-bike`}
                kind="bike"
                label="Bike photo"
                userId={userId}
                value={values.bike_path}
                src={imageUrls.bike}
                savedPath={saved?.bike_path ?? null}
                onChange={setImage('bike')}
                onBusyChange={onBikeBusy}
                disabled={pending}
                error={errors.bike_path}
              />
            </Section>

            <Section title="Bike builder" current={section === 'bike-builder'}>
              <BikeBuilder id={ID} values={values} onChange={set} errors={errors} />
            </Section>

            {/* Short sections leave a gap next to the preview. */}
            <div className={s.spare} aria-hidden="true">
              <LiquidPattern seed={section} width={800} height={500} stripes={10} />
            </div>
          </div>

          <aside className={s.previewCol} aria-label="Profile preview">
            <div className={s.previewSticky}>
              <p className={s.previewLabel}>Preview</p>
              <ProfilePreview
                data={{
                  ...values,
                  avatarUrl: imageUrls.avatar,
                  bikeUrl: imageUrls.bike,
                }}
              />
            </div>
          </aside>
        </div>

        <div className={s.dock}>
          <div ref={bannerRef} tabIndex={-1} className={s.banners}>
            {errors.form && (
              <div className={f.formError} role="alert">
                {errors.form}
              </div>
            )}
            {!errors.form && fieldErrors.length > 0 && (
              <div className={f.formError} role="alert">
                Check the highlighted {fieldErrors.length === 1 ? 'field' : 'fields'} and try again.
              </div>
            )}
            {showSuccess && state.status === 'success' && (
              <div className={f.formSuccess} role="status">
                {state.message}{' '}
                {state.profile.username && (
                  <Link className={f.link} href={`/u/${state.profile.username}`}>
                    View profile
                  </Link>
                )}
              </div>
            )}
          </div>

          <div className={dirty || pending || isUploading ? `${s.saveBar} ${s.armed}` : s.saveBar}>
            <p className={s.saveStatus} aria-live="polite">
              {saveStatus}
            </p>
            <button
              type="submit"
              className={`${f.buttonPrimary} ${s.save}`}
              // aria-disabled while saving keeps focus on the button; handleSubmit ignores repeats.
              disabled={isUploading}
              aria-disabled={pending || undefined}
              aria-busy={pending || undefined}
            >
              {pending && <span className={f.checker} aria-hidden="true" />}
              {pending ? 'Saving…' : onboarding ? 'Create profile' : 'Save profile'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}

// CSS hides the other sections on wider screens. They stay in the page so their values are
// still submitted.
function Section({ title, current, children }: { title: string; current: boolean; children: ReactNode }) {
  return (
    <fieldset className={current ? s.section : `${s.section} ${s.notCurrent}`}>
      <legend className={s.sectionTitle}>{title}</legend>
      {children}
    </fieldset>
  )
}

type TextFieldProps = {
  field: EditableProfileField
  label: string
  value: string
  onChange: (field: EditableProfileField, value: string) => void
  error?: string
  hint?: string
  required?: boolean
  /** Shares its row with the next field when there's room. */
  half?: boolean
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'name' | 'id'>

function TextField({ field, label, value, onChange, error, hint, required, half, ...rest }: TextFieldProps) {
  const id = `${ID}-${field}`
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')

  return (
    <div className={[f.field, f.cell, half && s.half].filter(Boolean).join(' ')}>
      <label className={f.label} htmlFor={id}>
        {label} {!required && <span className={f.optional}>(optional)</span>}
      </label>
      <input
        id={id}
        name={field}
        className={f.input}
        value={value}
        onChange={(e) => onChange(field, e.target.value)}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy || undefined}
        {...rest}
      />
      {hint && (
        <p id={`${id}-hint`} className={f.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className={f.error}>
          {error}
        </p>
      )}
    </div>
  )
}
