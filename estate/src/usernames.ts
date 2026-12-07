export const maxUsernameLength=24

export function cleanUsername(value:unknown): string | null {
  if(value===undefined) return ''
  if(typeof value!=='string') return null
  const normalized=value.normalize('NFC').trim().replace(/\s+/gu,' ')
  if(!normalized)return ''
  return normalized.length<=maxUsernameLength &&
    /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.-]*$/u.test(normalized)?normalized:null
}

export function usernameTaken(names:string[],username:string): boolean {
  return names.some(name=>name.toLowerCase()===username.toLowerCase())
}
