export interface Pharmacy {
  _id: string;
  name: string;
  branchName: string;
  dashboardUrl?: string;
  /** Subscription end as a Unix timestamp in milliseconds. */
  expired: number;
  logo?: string;
  phone?: string;
  cr?: string;
  address?: string;
  website_url?: string;
  tiktok?: string;
  twitter?: string;
  notes?: string;
  subscriptionType?: string;
  createdAt?: string;
  updatedAt?: string;
  expiryDate?: string;
}

/** Fields the public POST endpoint accepts; anything else is dropped server-side. */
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

export type BootStatus =
  | "idle"
  | "loading"
  | "ready"
  | "invalid"
  | "not-found"
  | "error";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function endpoint(baseUrl: string, branch: string) {
  return `${baseUrl.replace(/\/+$/, "")}/api/pharmacies/by-branch/${encodeURIComponent(branch)}`;
}

export function usePharmacy() {
  const config = useRuntimeConfig().public;
  const pharmacy = useState<Pharmacy | null>("pharmacy", () => null);
  const status = useState<BootStatus>("pharmacy:status", () => "idle");
  const now = useState<number>("pharmacy:now", () => Date.now());

  const branch = String(config.branch || "")
    .trim()
    .toLowerCase();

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

  async function load() {
    if (!SLUG.test(branch)) {
      status.value = "invalid";
      return;
    }
    status.value = "loading";
    try {
      const res = await $fetch<{ item: Pharmacy }>(
        endpoint(config.trueemitUrl, branch),
        { cache: "no-store" },
      );
      pharmacy.value = res.item;
      now.value = Date.now();
      status.value = "ready";
    } catch (e: any) {
      status.value =
        e?.statusCode === 404 || e?.response?.status === 404
          ? "not-found"
          : "error";
    }
  }

  /** Upload a logo to the TRUEEMIT file store under `{branch}/logos`. Returns the public URL. */
  async function uploadLogo(file: File) {
    const form = new FormData();
    form.append("file", file);
    const res = await $fetch<{ url: string }>(config.uploadUrl, {
      method: "POST",
      query: { dir: `${branch}/logos` },
      body: form,
    });
    return res.url;
  }

  async function update(data: Partial<PharmacyEditable>) {
    const body: Record<string, string> = {};
    for (const key of PHARMACY_EDITABLE)
      if (data[key] !== undefined) body[key] = String(data[key] ?? "");
    const res = await $fetch<{ item?: Pharmacy }>(
      endpoint(config.trueemitUrl, branch),
      { method: "POST", body },
    );
    pharmacy.value = res?.item ?? ({ ...pharmacy.value, ...body } as Pharmacy);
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
    branch,
    isExpired,
    daysLeft,
    load,
    update,
    uploadLogo,
    startClock,
  };
}
