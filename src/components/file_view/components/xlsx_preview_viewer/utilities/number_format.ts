export function decimalNumberFormat(
  format: string | undefined,
  change: -1 | 1,
): string | null {
  const source = !format || format === "General" ? "0" : format;
  const tokens = source.replace(/"(?:[^"]|"")*"|\[[^\]]*\]|\\./g, "");
  if (/[a-z]/i.test(tokens)) return null;
  let found = false;
  const result = source.replace(
    /"(?:[^"]|"")*"|\[[^\]]*\]|\\.|[#0][#0,]*(?:\.[#0]+)?/g,
    (token) => {
      if (!/^[#0]/.test(token)) return token;
      found = true;
      const [integer, fraction = ""] = token.split(".");
      const count = Math.max(0, Math.min(10, fraction.length + change));
      return integer + (count ? "." + "0".repeat(count) : "");
    },
  );
  return found ? result : null;
}
