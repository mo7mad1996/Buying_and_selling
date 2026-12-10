/** The business this install belongs to, stored in our own database (see server/utils/license.ts). */
export interface Pharmacy {
  id: string;
  name: string;
  /** Subscription end as a Unix timestamp in milliseconds. */
  expired: number;
  logo?: string;
  phone?: string;
  cr?: string;
  address?: string;
  website_url?: string;
  tiktok?: string;
  twitter?: string;
  createdAt?: string;
  updatedAt?: string;
}

/** Fields Settings can change; the subscription end only changes through /trueemit/new_period. */
export const PHARMACY_EDITABLE = [
  "name",
  "logo",
  "phone",
  "cr",
  "address",
  "website_url",
  "tiktok",
  "twitter",
] as const;
export type PharmacyEditable = Pick<
  Pharmacy,
  (typeof PHARMACY_EDITABLE)[number]
>;

/**
 * idle/loading: not known yet. ready: business loaded (check isExpired).
 * setup: activation pending (secret file present). not-found: never activated. error: server unreachable.
 */
export type BootStatus =
  | "idle"
  | "loading"
  | "ready"
  | "setup"
  | "not-found"
  | "error";

type LicenseState = "setup" | "active" | "expired" | "missing";

export function usePharmacy() {
  const pharmacy = useState<Pharmacy | null>("pharmacy", () => null);
  const status = useState<BootStatus>("pharmacy:status", () => "idle");
  const now = useState<number>("pharmacy:now", () => Date.now());

  const isExpired = computed(
    () => !!pharmacy.value && now.value >= Number(pharmacy.value.expired),
  );
  const daysLeft = computed(() =>
    pharmacy.value
      ? Math.max(
          0,
          Math.ceil((Number(pharmacy.value.expired) - now.value) / 86_400_000),
        )
      : 0,
  );

  /** Reads the activation state and the business from our server. */
  async function load() {
    status.value = "loading";
    try {
      const res = await api<{ state: LicenseState; business: Pharmacy | null }>(
        "/trueemit/isvalid",
      );
      pharmacy.value = res.business;
      now.value = Date.now();
      status.value =
        res.state === "setup"
          ? "setup"
          : res.state === "missing"
            ? "not-found"
            : "ready";
    } catch {
      status.value = "error";
    }
  }

  /** Saves an image in the project's uploads folder. Returns its URL. */
  async function uploadLogo(file: File) {
    const form = new FormData();
    form.append("file", file);
    const res = await api<{ url: string }>("/trueemit/upload", {
      method: "POST",
      body: form,
    });
    return res.url;
  }

  async function update(data: Partial<PharmacyEditable>) {
    const body: Record<string, string> = {};
    for (const key of PHARMACY_EDITABLE)
      if (data[key] !== undefined) body[key] = String(data[key] ?? "");
    const res = await api<{ item: Pharmacy }>("/trueemit/shop", {
      method: "PATCH",
      body,
    });
    pharmacy.value = res.item;
    return pharmacy.value;
  }

  /** Re-evaluate expiry every minute so an open session locks itself when the subscription ends. */
  function startClock() {
    if (import.meta.server) return;
    const id = window.setInterval(() => (now.value = Date.now()), 60_000);
    return () => window.clearInterval(id);
  }

  return {
    pharmacy,
    status,
    isExpired,
    daysLeft,
    load,
    update,
    uploadLogo,
    startClock,
  };
}
