<script setup lang="ts">
import gsap from "gsap";
import {
  PHARMACY_EDITABLE,
  type PharmacyEditable,
} from "~/composables/usePharmacy";

const { user, can, updateProfile } = useAuth();
const { users } = useDb();
const { pharmacy, update, uploadLogo } = usePharmacy();
const { theme, set: setTheme } = useTheme();

/* ------------------------------------------------ open on a phone (LAN link + QR) */
// start.bat passes the LAN address; when the page is already opened over the LAN, use that.
const shareUrl = computed(() => {
  const lan = String(useRuntimeConfig().public.lanUrl || "");
  if (lan) return lan;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1"
    ? ""
    : window.location.origin;
});
const linkCopied = ref(false);
async function copyShareUrl() {
  linkCopied.value = await copyText(shareUrl.value);
  setTimeout(() => (linkCopied.value = false), 2000);
}
const { locale, setLocale } = useI18n();

/* ------------------------------------------------ profile */
const profile = reactive({
  name: user.value?.name ?? "",
  username: user.value?.username ?? "",
  current: "",
  password: "",
  confirm: "",
});
const profileMsg = ref<{ ok: boolean; text: string } | null>(null);

async function saveProfile() {
  const u = user.value!;
  const username = profile.username.trim();
  if (
    users.items.value.some(
      (x) =>
        x.id !== u.id && x.username.toLowerCase() === username.toLowerCase(),
    )
  )
    return (profileMsg.value = { ok: false, text: "settings.usernameTaken" });
  if (profile.password && profile.password !== profile.confirm)
    return (profileMsg.value = {
      ok: false,
      text: "settings.passwordMismatch",
    });
  // The server checks the current password before accepting a new one.
  const res = await updateProfile({
    name: profile.name.trim(),
    username,
    ...(profile.password
      ? { currentPassword: profile.current, password: profile.password }
      : {}),
  });
  if (res === "wrong-password")
    return (profileMsg.value = { ok: false, text: "settings.wrongPassword" });
  if (res === "username-taken")
    return (profileMsg.value = { ok: false, text: "settings.usernameTaken" });
  if (res !== "ok") return;
  Object.assign(profile, { current: "", password: "", confirm: "" });
  profileMsg.value = { ok: true, text: "common.saved" };
}

/* ------------------------------------------------ pharmacy (permission: pharmacy_edit) */
const org = reactive<Record<keyof PharmacyEditable, string>>(
  Object.fromEntries(
    PHARMACY_EDITABLE.map((k) => [k, String(pharmacy.value?.[k] ?? "")]),
  ) as any,
);
const orgMsg = ref<{ ok: boolean; text: string } | null>(null);
const saving = ref(false);
const uploading = ref(false);
const fileInput = ref<HTMLInputElement>();

async function onLogo(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024)
    return (orgMsg.value = { ok: false, text: "settings.tooLarge" });
  uploading.value = true;
  orgMsg.value = null;
  try {
    org.logo = await uploadLogo(file);
  } catch {
    orgMsg.value = { ok: false, text: "settings.uploadFailed" };
  } finally {
    uploading.value = false;
    if (fileInput.value) fileInput.value.value = "";
  }
}

async function saveOrg() {
  saving.value = true;
  orgMsg.value = null;
  try {
    await update(org);
    orgMsg.value = { ok: true, text: "common.saved" };
  } catch {
    orgMsg.value = { ok: false, text: "settings.saveFailed" };
  } finally {
    saving.value = false;
  }
}

const textFields = PHARMACY_EDITABLE.filter(
  (k) => k !== "logo" && k !== "address",
);

/* ------------------------------------------------ tabs */
// The user's own settings are always available; the rest depend on permissions.
const ALL_TABS = [
  { key: "profile", label: "settings.profile", icon: "lucide:user" },
  {
    key: "business",
    label: "settings.pharmacy",
    icon: "lucide:house",
    permission: "pharmacy_edit" as const,
  },
];
const tabs = computed(() => ALL_TABS.filter((t) => can(t.permission)));

const route = useRoute();
const router = useRouter();
const active = computed({
  get: () =>
    tabs.value.find((t) => t.key === route.query.tab)?.key ?? "profile",
  set: (key) => router.replace({ query: { ...route.query, tab: key } }),
});

// Sliding indicator under the active tab.
const tabEls = ref<Record<string, HTMLElement>>({});
const indicator = ref<HTMLElement>();
function moveIndicator(animate = true) {
  const el = tabEls.value[active.value];
  if (!el || !indicator.value) return;
  gsap.to(indicator.value, {
    x: el.offsetLeft,
    width: el.offsetWidth,
    duration: animate ? 0.45 : 0,
    ease: "power3.out",
  });
}
watch(active, () => nextTick(() => moveIndicator()));
watch(locale, () => nextTick(() => moveIndicator(false)));
onMounted(() => nextTick(() => moveIndicator(false)));

// Arrow keys move between tabs (reversed in RTL), Home/End jump to the ends.
function onTabKey(e: KeyboardEvent) {
  const keys = tabs.value.map((t) => t.key);
  const i = keys.indexOf(active.value);
  const rtl = document.dir === "rtl";
  const next = {
    ArrowRight: rtl ? i - 1 : i + 1,
    ArrowLeft: rtl ? i + 1 : i - 1,
    Home: 0,
    End: keys.length - 1,
  }[e.key];
  if (next === undefined) return;
  e.preventDefault();
  const key = keys[(next + keys.length) % keys.length]!;
  active.value = key;
  nextTick(() => tabEls.value[key]?.focus());
}

const onEnter = (el: Element, done: () => void) =>
  gsap.fromTo(
    el,
    { opacity: 0, y: 10 },
    {
      opacity: 1,
      y: 0,
      duration: 0.35,
      ease: "power2.out",
      clearProps: "transform",
      onComplete: done,
    },
  );
const onLeave = (el: Element, done: () => void) =>
  gsap.to(el, { opacity: 0, duration: 0.12, onComplete: done });
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="display">{{ $t("settings.title") }}</h1>
        <p>{{ $t("settings.subtitle") }}</p>
      </div>
      <AppUpdate v-if="can('app_update')" />
    </div>

    <!-- Tab bar -->
    <div v-reveal class="relative -mb-2 overflow-x-auto border-b border-line">
      <div
        class="relative flex min-w-max gap-1"
        role="tablist"
        :aria-label="$t('settings.title')"
        @keydown="onTabKey"
      >
        <button
          v-for="tab in tabs"
          :id="`tab-${tab.key}`"
          :key="tab.key"
          :ref="(el) => el && (tabEls[tab.key] = el as HTMLElement)"
          type="button"
          role="tab"
          :aria-selected="active === tab.key"
          :aria-controls="`panel-${tab.key}`"
          :tabindex="active === tab.key ? 0 : -1"
          class="relative flex items-center gap-2 px-3.5 pt-2 pb-3 text-[14px] font-medium transition-colors"
          :class="
            active === tab.key
              ? 'text-ink [&_svg]:text-accent'
              : 'text-muted hover:text-ink'
          "
          @click="active = tab.key"
        >
          <AppIcon :name="tab.icon" :size="16" />
          {{ $t(tab.label) }}
        </button>
        <span
          ref="indicator"
          class="absolute bottom-0 left-0 h-0.5 w-0 rounded-full bg-ink"
          aria-hidden="true"
        />
      </div>
    </div>

    <Transition :css="false" mode="out-in" @enter="onEnter" @leave="onLeave">
      <!-- Profile: account details and appearance together -->
      <div
        v-if="active === 'profile'"
        id="panel-profile"
        key="profile"
        role="tabpanel"
        aria-labelledby="tab-profile"
        class="flex flex-col gap-4"
      >
        <section class="card">
          <div class="mb-5 [&_p]:mt-1">
            <h2 class="card-heading">{{ $t("settings.profile") }}</h2>
            <p class="text-muted">{{ $t("settings.profileHint") }}</p>
          </div>
          <form class="form-grid" @submit.prevent="saveProfile">
            <label class="field"
              ><span>{{ $t("common.name") }}</span
              ><input v-model="profile.name" class="input" required
            /></label>
            <label class="field"
              ><span>{{ $t("auth.username") }}</span
              ><input
                v-model="profile.username"
                class="input"
                required
                pattern="[A-Za-z0-9._\-]+"
            /></label>
            <label class="field full"
              ><span>{{ $t("settings.currentPassword") }}</span
              ><input
                v-model="profile.current"
                class="input"
                type="password"
                autocomplete="current-password"
                :required="!!profile.password"
              /><small>{{ $t("settings.passwordHint") }}</small></label
            >
            <label class="field"
              ><span>{{ $t("settings.newPassword") }}</span
              ><input
                v-model="profile.password"
                class="input"
                type="password"
                autocomplete="new-password"
                minlength="6"
            /></label>
            <label class="field"
              ><span>{{ $t("settings.confirmPassword") }}</span
              ><input
                v-model="profile.confirm"
                class="input"
                type="password"
                autocomplete="new-password"
            /></label>
            <div class="full flex items-center gap-2 justify-between">
              <div
                v-if="profileMsg"
                :class="profileMsg.ok ? 'ok-box' : 'error-box'"
              >
                {{ $t(profileMsg.text) }}
              </div>
              <span v-else />
              <button class="btn" type="submit">{{ $t("common.save") }}</button>
            </div>
          </form>
        </section>

        <section class="card">
          <div class="mb-5 [&_p]:mt-1">
            <h2 class="card-heading">{{ $t("settings.appearance") }}</h2>
            <p class="text-muted">{{ $t("settings.appearanceHint") }}</p>
          </div>
          <div class="form-grid">
            <div class="field">
              <span>{{ $t("settings.theme") }}</span>
              <div class="segmented">
                <button
                  :class="{ on: theme === 'light' }"
                  @click="setTheme('light')"
                >
                  {{ $t("settings.light") }}
                </button>
                <button
                  :class="{ on: theme === 'dark' }"
                  @click="setTheme('dark')"
                >
                  {{ $t("settings.dark") }}
                </button>
              </div>
            </div>
            <div class="field">
              <span>{{ $t("settings.language") }}</span>
              <div class="segmented">
                <button
                  :class="{ on: locale === 'ar' }"
                  @click="setLocale('ar')"
                >
                  العربية
                </button>
                <button
                  :class="{ on: locale === 'en' }"
                  @click="setLocale('en')"
                >
                  English
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- Open on a phone: scan to reach this dashboard from any device on the same network -->
        <section class="card">
          <div class="mb-5 [&_p]:mt-1">
            <h2 class="card-heading">{{ $t("settings.share") }}</h2>
            <p class="text-muted">{{ $t("settings.shareHint") }}</p>
          </div>
          <div
            v-if="shareUrl"
            class="flex flex-col items-center gap-6 sm:flex-row sm:items-center"
          >
            <div class="board shrink-0 p-4!">
              <ProductCode :code="shareUrl" type="qr" :size="200" />
            </div>
            <div class="flex min-w-0 flex-col gap-3">
              <ol
                class="m-0 flex list-decimal flex-col gap-1.5 ps-5 text-[13px] text-ink-2"
              >
                <li>{{ $t("settings.shareStep1") }}</li>
                <li>{{ $t("settings.shareStep2") }}</li>
              </ol>
              <div class="flex items-center gap-2">
                <code
                  class="mono min-w-0 truncate rounded-md border border-line bg-surface px-3 py-2"
                  >{{ shareUrl }}</code
                >
                <button
                  type="button"
                  class="tool shrink-0"
                  @click="copyShareUrl"
                >
                  <AppIcon
                    :name="linkCopied ? 'lucide:shield' : 'lucide:file-text'"
                    :size="15"
                  />{{
                    linkCopied ? $t("users.copied") : $t("settings.copyLink")
                  }}
                </button>
              </div>
            </div>
          </div>
          <p v-else class="paper m-0 text-[13px]">
            {{ $t("settings.shareUnavailable") }}
            <code class="mono">start.bat</code>
          </p>
        </section>
      </div>

      <!-- Business details -->
      <section
        v-else-if="active === 'business' && can('pharmacy_edit')"
        id="panel-business"
        key="business"
        role="tabpanel"
        aria-labelledby="tab-business"
        class="card"
      >
        <div class="mb-5 [&_p]:mt-1">
          <h2 class="card-heading">{{ $t("settings.pharmacy") }}</h2>
          <p class="text-muted">{{ $t("settings.pharmacyHint") }}</p>
        </div>
        <form class="form-grid" @submit.prevent="saveOrg">
          <div class="field full">
            <span>{{ $t("settings.fields.logo") }}</span>
            <div class="flex items-center gap-4">
              <img
                v-if="org.logo"
                :src="org.logo"
                alt=""
                class="h-14 w-auto max-w-md rounded-xl border border-line object-contain"
              />
              <span
                v-else
                class="size-14 rounded-xl border border-line grid place-items-center bg-surface text-faint"
                ><AppIcon name="lucide:upload"
              /></span>
              <!-- The image types the server accepts (server/api/trueemit/upload.post.ts) -->
              <input
                ref="fileInput"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,image/x-icon,.png,.jpg,.jpeg,.jfif,.webp,.gif,.avif,.bmp,.ico"
                hidden
                @change="onLogo"
              />
              <button
                type="button"
                class="tool"
                :disabled="uploading"
                @click="fileInput?.click()"
              >
                <AppIcon name="lucide:upload" :size="16" />{{
                  uploading
                    ? $t("settings.uploading")
                    : $t("settings.uploadLogo")
                }}
              </button>
            </div>
          </div>
          <label v-for="k in textFields" :key="k" class="field">
            <span>{{ $t(`settings.fields.${k}`) }}</span>
            <input
              v-model="org[k]"
              class="input"
              :type="k === 'website_url' ? 'url' : 'text'"
              :required="k === 'name'"
              :dir="k === 'phone' || k.includes('url') ? 'ltr' : undefined"
            />
          </label>
          <label class="field full"
            ><span>{{ $t("settings.fields.address") }}</span
            ><textarea v-model="org.address" class="input" rows="2" />
          </label>
          <div class="full flex items-center gap-2 justify-between">
            <div v-if="orgMsg" :class="orgMsg.ok ? 'ok-box' : 'error-box'">
              {{ $t(orgMsg.text) }}
            </div>
            <span v-else />
            <button class="btn" type="submit" :disabled="saving || uploading">
              {{ saving ? $t("common.saving") : $t("common.save") }}
            </button>
          </div>
        </form>
      </section>
    </Transition>
  </div>
</template>
