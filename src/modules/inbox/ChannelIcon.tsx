import { CHANNEL_LABEL, type Channel } from './channels'

/** Marca de canal simplificada, con nombre accesible (el color solo no basta). */
export function ChannelIcon({ channel, size = 20 }: { channel: Channel; size?: number }) {
  const label = CHANNEL_LABEL[channel]
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox="0 0 24 24" className="channel-icon" data-channel={channel}>
      {channel === 'whatsapp' && (<>
        <circle cx="12" cy="12" r="12" fill="#25d366" />
        <path fill="#fff" d="M12 5.2a6.8 6.8 0 0 0-5.9 10.2L5.2 18.8l3.5-.9A6.8 6.8 0 1 0 12 5.2Zm3.9 9.5c-.2.5-1 .9-1.4 1-.4 0-.8.2-2.6-.6-2.2-.9-3.5-3.1-3.6-3.3-.1-.1-.9-1.2-.9-2.3s.6-1.6.8-1.8c.2-.2.4-.3.6-.3h.4c.1 0 .3 0 .5.4l.7 1.6c.1.1.1.3 0 .4l-.3.4-.3.3c-.1.1-.2.3-.1.5.1.2.6 1 1.3 1.6.9.8 1.6 1 1.8 1.1.2.1.4.1.5-.1l.7-.8c.2-.2.3-.2.5-.1l1.6.8c.2.1.4.2.4.3.1.1.1.5-.1.9Z" />
      </>)}
      {channel === 'instagram' && (<>
        <defs><linearGradient id="ig-g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#feda75" /><stop offset=".35" stopColor="#fa7e1e" /><stop offset=".65" stopColor="#d62976" /><stop offset="1" stopColor="#4f5bd5" /></linearGradient></defs>
        <rect width="24" height="24" rx="7" fill="url(#ig-g)" />
        <rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="none" stroke="#fff" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" strokeWidth="1.8" />
        <circle cx="16.1" cy="7.9" r="1" fill="#fff" />
      </>)}
      {channel === 'messenger' && (<>
        <circle cx="12" cy="12" r="12" fill="#0084ff" />
        <path fill="#fff" d="M12 5c-3.9 0-7 2.9-7 6.6 0 2 .9 3.8 2.5 5v2.4l2.3-1.3c.7.2 1.4.3 2.2.3 3.9 0 7-2.9 7-6.6S15.9 5 12 5Zm.7 8.8-1.8-1.9-3.4 1.9 3.8-4 1.8 1.9 3.4-1.9-3.8 4Z" />
      </>)}
    </svg>
  )
}
