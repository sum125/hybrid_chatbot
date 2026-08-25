import { supabase } from './supabaseClient'
import { categorizeEmotion, type EmotionCategory } from './emotionPalette'

export interface ArchiveRecord {
  date: string
  userDefinedEmotion: string
  cause: string
  oneLine: string
  category?: EmotionCategory
}

const POLISH_TARGET_COUNT = 7

interface ArchiveRow {
  date: string
  user_defined_emotion: string
  cause: string
  one_line: string
  category: string | null
}

function rowToRecord(row: ArchiveRow): ArchiveRecord {
  return {
    date: row.date,
    userDefinedEmotion: row.user_defined_emotion,
    cause: row.cause,
    oneLine: row.one_line,
    category: (row.category as EmotionCategory | null) ?? undefined,
  }
}

/** Loads every record for whoever's currently logged in — from any device,
 *  since this reads from Supabase rather than local storage. Empty array
 *  if nobody's logged in, or on any read error (fails soft; never blocks
 *  the rest of the UI). */
export async function loadArchive(): Promise<ArchiveRecord[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return []

  const { data, error } = await supabase
    .from('archive_records')
    .select('date, user_defined_emotion, cause, one_line, category')
    .eq('user_id', user.id)
    .order('date', { ascending: true })

  if (error || !data) {
    console.error('Failed to load archive', error)
    return []
  }
  return data.map(rowToRecord)
}

export async function appendToArchive(record: ArchiveRecord): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return

  const { error } = await supabase.from('archive_records').insert({
    user_id: user.id,
    date: record.date,
    user_defined_emotion: record.userDefinedEmotion,
    cause: record.cause,
    one_line: record.oneLine,
    category: record.category ?? null,
  })
  if (error) console.error('Failed to save archive record', error)
}

export async function getPolishLevel(): Promise<number> {
  const records = await loadArchive()
  return Math.min(1, records.length / POLISH_TARGET_COUNT)
}

// 저장 당시 category가 없는 옛날 기록(마이그레이션 없이 그대로 둔 것)은 표시할 때
// 즉석으로 분류해줌 — 그래서 항상 이 함수를 거쳐서 카테고리를 읽어야 함.
export function recordCategory(record: ArchiveRecord): EmotionCategory {
  return record.category ?? categorizeEmotion(record.userDefinedEmotion)
}

export function groupByCategory(records: ArchiveRecord[]): Record<EmotionCategory, ArchiveRecord[]> {
  const groups = {} as Record<EmotionCategory, ArchiveRecord[]>
  for (const record of records) {
    const category = recordCategory(record)
    ;(groups[category] ??= []).push(record)
  }
  return groups
}
