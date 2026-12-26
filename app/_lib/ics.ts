// Formato iCalendar (RFC 5545), aceito por iPhone, Google e Outlook.

export type CalendarEvent = {
  id: string;
  start: Date;
  minutes: number;
  title: string;
  location: string;
  description?: string;
  cancelled?: boolean;
};

const stamp = (date: Date) =>
  date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

const escape = (value: string) =>
  value
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replace(/\r?\n|\r/g, "\\n");

/** Linhas longas são quebradas com um espaço no começo da continuação. */
const fold = (line: string) => line.match(/.{1,60}/gu)?.join("\r\n ") ?? line;

export function toIcs(name: string, events: CalendarEvent[]) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//barber//agenda//PT-BR",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${escape(name)}`,
    ...events.flatMap((event) => [
      "BEGIN:VEVENT",
      `UID:${event.id}@barber`,
      `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(event.start)}`,
      `DTEND:${stamp(new Date(event.start.getTime() + event.minutes * 60_000))}`,
      `SUMMARY:${escape(event.title)}`,
      `LOCATION:${escape(event.location)}`,
      ...(event.description
        ? [`DESCRIPTION:${escape(event.description)}`]
        : []),
      `STATUS:${event.cancelled ? "CANCELLED" : "CONFIRMED"}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:Lembrete",
      "TRIGGER:-PT1H",
      "END:VALARM",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

export function icsResponse(filename: string, body: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${filename}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
