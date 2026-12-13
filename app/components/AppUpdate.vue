<script setup lang="ts">
import { FetchError } from 'ofetch'
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/vue/alert-dialog'

const { t } = useI18n()

// installing: the new version is downloaded and install.bat is building it; the page waits for the
// server to go down and come back, then reloads into the new version.
const installing = ref(false)

async function update() {
  try {
    const res = await api<{ ok: boolean; dev?: boolean; branch: string }>('/trueemit/update', { method: 'POST' })
    // A development copy answers without changing anything.
    if (res.dev) throw new Error(t('update.dev', { branch: res.branch }))
    installing.value = true
    waitForRestart()
  } catch (err) {
    if (!(err instanceof FetchError)) throw err
    const data = apiErrorData(err)
    if (data.reason === 'source') throw new Error(t('update.source'))
    if (data.reason === 'desktop') throw new Error(t('update.desktop'))
    throw new Error(t('update.failed', { reason: String(data.reason ?? apiErrorCode(err)) }))
  }
}

async function waitForRestart() {
  let wentDown = false
  for (;;) {
    await new Promise((r) => setTimeout(r, 4000))
    const up = await fetch('/api/auth/me', { cache: 'no-store' }).then(
      (r) => r.status < 500,
      () => false,
    )
    if (!up) wentDown = true
    else if (wentDown) return location.reload()
  }
}
</script>

<template>
  <AlertDialog :pending-announcement="$t('update.downloading')">
    <AlertDialogTrigger class="tool">
      <AppIcon name="lucide:cloud-download" :size="16" />{{ $t('update.button') }}
    </AlertDialogTrigger>
    <AlertDialogBackdrop class="update-backdrop" />
    <AlertDialogContent class="update-dialog">
      <span class="grid size-11 place-items-center rounded-xl bg-accent/10 text-accent">
        <AppIcon name="lucide:cloud-download" :size="22" />
      </span>
      <div class="flex flex-col gap-1.5">
        <AlertDialogTitle class="m-0 text-lg font-semibold text-ink">{{ $t('update.title') }}</AlertDialogTitle>
        <AlertDialogDescription class="m-0 text-[13px] leading-6 text-muted">{{ $t('update.description') }}</AlertDialogDescription>
      </div>
      <AlertDialogClose value="confirm" :action="update">
        <template #render="{ props, state }">
          <p v-if="state.error" class="error-box m-0" role="alert">{{ (state.error as Error).message }}</p>
          <div class="flex justify-end gap-2">
            <AlertDialogClose class="tool">{{ $t('common.cancel') }}</AlertDialogClose>
            <button v-bind="props" class="btn">
              <AppIcon v-if="state.pending" name="lucide:loader-circle" :size="16" class="animate-spin" />
              {{ state.pending ? $t('update.downloading') : state.error ? $t('update.retry') : $t('update.confirm') }}
            </button>
          </div>
        </template>
      </AlertDialogClose>
    </AlertDialogContent>
  </AlertDialog>

  <Teleport to="body">
    <div v-if="installing" class="fixed inset-0 z-[100] grid place-items-center bg-canvas/90 p-6 backdrop-blur-sm" role="status" aria-live="polite">
      <div class="flex max-w-sm flex-col items-center gap-3 text-center">
        <AppIcon name="lucide:loader-circle" :size="32" class="animate-spin text-accent" />
        <strong class="text-lg">{{ $t('update.installing') }}</strong>
        <p class="m-0 text-[13px] leading-6 text-muted">{{ $t('update.installingHint') }}</p>
      </div>
    </div>
  </Teleport>
</template>
