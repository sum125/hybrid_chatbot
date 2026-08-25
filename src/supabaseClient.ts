import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  // 개발 중 설정을 깜빡했을 때 조용히 실패하는 대신 바로 알 수 있게.
  console.error(
    'Supabase 환경변수가 없어요. .env.local에 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY를 설정해주세요.'
  )
}

export const supabase = createClient(url ?? '', anonKey ?? '')
