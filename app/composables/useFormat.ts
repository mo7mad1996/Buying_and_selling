export function useFormat() {
  const { locale } = useI18n();
  const tag = computed(() => (locale.value === "ar" ? "ar-EG" : "en-US"));

  const money = (n: number) =>
    new Intl.NumberFormat(tag.value, {
      style: "currency",
      currency: "EGP",
      maximumFractionDigits: 2,
    }).format(n || 0);
  const num = (n: number) => new Intl.NumberFormat(tag.value).format(n || 0);
  const date = (d: string | number | Date) =>
    new Intl.DateTimeFormat(tag.value, { dateStyle: "medium" }).format(
      new Date(d),
    );
  const dateTime = (d: string | number | Date) =>
    new Intl.DateTimeFormat(tag.value, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(d));

  return { money, num, date, dateTime };
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** `TRUEEMIT` followed by 16 random letters/digits. */
export function generateProductCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return (
    "TRUEEMIT-" +
    Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("")
  );
}

export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

/** Local calendar day as YYYY-MM-DD, `offset` days after `from` (default now). */
export function dayISO(offset = 0, from: string | number | Date = Date.now()) {
  const d = new Date(from);
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
