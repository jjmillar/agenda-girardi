import type { Channel } from './channels'
export interface Conversation {
  id: string; channel: Channel; external_id: string; contact_name: string | null
  client_id: string | null; client: { id: string; first_names: string; last_name_p: string | null } | null
  last_message_at: string | null; last_message_preview: string | null; unread_count: number
}
export interface Message { id: string; direction: 'in' | 'out'; body: string; status: string; sent_at: string }
