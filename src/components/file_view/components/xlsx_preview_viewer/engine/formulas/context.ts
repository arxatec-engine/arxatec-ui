import type { CalculationContext } from "../domain/types.js";

export function seededValue(seed: number, key: string): number {
  let value = seed >>> 0;
  for (const character of key)
    value = Math.imul(value ^ character.charCodeAt(0), 16777619) >>> 0;
  value ^= value >>> 16;
  value = Math.imul(value, 2246822507);
  value ^= value >>> 13;
  return (value >>> 0) / 4294967296;
}

function calendarSerial(
  context: CalculationContext,
  date1904: boolean,
): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: context.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(context.timestamp));
  const part = (name: string) =>
    Number(parts.find((entry) => entry.type === name)?.value ?? 0);
  return (
    Date.UTC(
      part("year"),
      part("month") - 1,
      part("day"),
      part("hour"),
      part("minute"),
      part("second"),
    ) /
      86400000 +
    (date1904 ? 24107 : 25569)
  );
}

export function contextualFormula(
  formula: string,
  key: string,
  context: CalculationContext,
  date1904: boolean,
): string {
  let occurrence = 0;
  return formula
    .split(/("(?:[^"]|"")*")/)
    .map((piece, index) =>
      index % 2
        ? piece
        : piece.replace(
            /(?<![\w.])(?:_xlfn\.)?(NOW|TODAY|RAND)\s*\(\s*\)|(?<![\w.])(?:_xlfn\.)?(RANDBETWEEN|RANDARRAY)\s*\(/gi,
            (
              _match,
              simple: string | undefined,
              parameterized: string | undefined,
            ) => {
              const name = (simple ?? parameterized ?? "").toUpperCase();
              if (name === "NOW" || name === "TODAY") {
                const serial = calendarSerial(context, date1904);
                return String(name === "TODAY" ? Math.floor(serial) : serial);
              }
              const random = seededValue(
                context.seed,
                `${key}:${occurrence++}`,
              );
              return name === "RAND"
                ? String(random)
                : `_ARX_${name}(${random},`;
            },
          ),
    )
    .join("");
}
