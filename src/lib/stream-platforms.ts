/** Platforms for "Also stream to". Shared by the dashboard form and the server action. */
export const STREAM_PLATFORMS = {
  youtube: {
    label: "YouTube",
    defaultUrl: "rtmp://a.rtmp.youtube.com/live2",
    help: "YouTube Studio → Create → Go live → Stream. Copy the stream key (the server URL is filled in for you).",
  },
  linkedin: {
    label: "LinkedIn",
    defaultUrl: "",
    help: "LinkedIn → Create a live event → choose \"Custom stream (RTMP)\". Copy both the stream URL and the stream key.",
  },
  facebook: {
    label: "Facebook",
    defaultUrl: "rtmps://live-api-s.facebook.com:443/rtmp/",
    help: "Facebook → Live video → Streaming software. Copy the stream key (the server URL is filled in for you).",
  },
  custom: {
    label: "Other (RTMP)",
    defaultUrl: "",
    help: "Any platform that gives you an RTMP or RTMPS server URL and a stream key, such as Vimeo, Twitch, X, Teams town halls or Telegram.",
  },
} as const;

export type StreamPlatform = keyof typeof STREAM_PLATFORMS;

/** Popular services that accept an RTMP stream, offered under "Other (RTMP)". */
export const OTHER_PRESETS: { name: string; url: string; help: string }[] = [
  { name: "Vimeo", url: "", help: "Vimeo → your live event → Stream with RTMP (paid Vimeo plans). Copy the RTMP URL and stream key." },
  { name: "Twitch", url: "rtmp://live.twitch.tv/app", help: "Twitch Creator Dashboard → Settings → Stream. Copy the primary stream key." },
  { name: "X (Twitter)", url: "", help: "X Media Studio → Producer → add an RTMP source. Copy its URL and stream key." },
  { name: "Microsoft Teams town hall", url: "", help: "Teams town hall (Teams Premium) → production settings → use an RTMP-In encoder. Copy the URL and key." },
  { name: "Telegram", url: "", help: "Telegram channel or group → Live stream → stream with another app. Copy the server URL and stream key." },
  { name: "Restream", url: "rtmp://live.restream.io/live", help: "Restream passes your stream on to many more platforms at once. Copy your Restream stream key." },
  { name: "Kick", url: "", help: "Kick → Creator dashboard → Settings → Stream URL & key." },
];

/** Shows only the last 4 characters of a stream key. */
export function maskKey(key: string) {
  return key.length <= 4 ? "••••" : `••••••${key.slice(-4)}`;
}
