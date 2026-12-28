import f from '../Form/form.module.css'

interface FormMessageProps {
  status: 'idle' | 'error' | 'success'
  message?: string
}

// Form-level result. Errors interrupt (alert); successes are polite (status).
export default function FormMessage({ status, message }: FormMessageProps) {
  if (!message || status === 'idle') return null
  return status === 'error' ? (
    <p role="alert" className={f.formError}>
      {message}
    </p>
  ) : (
    <p role="status" className={f.formSuccess}>
      {message}
    </p>
  )
}
