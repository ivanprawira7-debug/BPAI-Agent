import { randomUUID } from "node:crypto";

/** Ikuti format ID yang seragam di tab; gunakan UUID bila formatnya tidak dapat disimpulkan. */
export function generateNextSheetId(values: string[], dataType: string): string {
  const ids = values.map(value => value.trim()).filter(Boolean);
  if (!ids.length) return ["integer", "decimal"].includes(dataType) ? "1" : randomUUID();
  if (ids.every(id => /^\d+$/.test(id))) {
    const width = Math.max(...ids.map(id => id.length));
    const next = ids.reduce((max, id) => {
      const number = BigInt(id);
      return number > max ? number : max;
    }, BigInt(0)) + BigInt(1);
    return next.toString().padStart(width, "0");
  }
  const parts = ids.map(id => /^(.*?)(\d+)$/.exec(id));
  if (parts.every((part): part is RegExpExecArray => part !== null) &&
      parts.every(part => part[1] === parts[0][1])) {
    const prefix = parts[0][1];
    const width = Math.max(...parts.map(part => part[2].length));
    const next = parts.reduce((max, part) => {
      const number = BigInt(part[2]);
      return number > max ? number : max;
    }, BigInt(0)) + BigInt(1);
    return `${prefix}${next.toString().padStart(width, "0")}`;
  }
  return randomUUID();
}
