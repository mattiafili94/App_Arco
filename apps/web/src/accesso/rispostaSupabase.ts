/** I dati di una risposta di Supabase; se il server ha risposto con un errore, lo lancia. */
export function controlla<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}
