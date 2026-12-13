<script setup lang="ts">
import type { User } from '~/composables/useDb'
import { ALL_PERMISSIONS, normalizePermissions, type Permission } from '~/composables/usePermissions'

definePageMeta({ permission: 'users_manage' })

const { t } = useI18n()
const { users, roles, sales, treasuryMoves, moveTreasury } = useDb()
const { user: me } = useAuth()
const { money, num, dateTime } = useFormat()

const q = ref('')
const list = computed(() => {
  const s = q.value.trim().toLowerCase()
  return users.items.value.filter((u) => !s || u.name.toLowerCase().includes(s) || u.username.toLowerCase().includes(s))
})
const salesCount = (id: string) => sales.items.value.filter((s) => s.userId === id).length

/* create / edit */
const open = ref(false)
const editing = ref<User | null>(null)
const form = reactive({ name: '', username: '', password: '', confirm: '', permissions: [] as Permission[], active: true, treasury: 0 })
const rolePerms = (id: string) => {
  const r = roles.get(id)
  return r?.system ? [...ALL_PERMISSIONS] : normalizePermissions(r?.permissions ?? [])
}
// Normalized so permissions saved before the customers split show up as the new keys.
const userPerms = (u: User) => (u.permissions ? normalizePermissions(u.permissions) : rolePerms(u.roleId))

const error = ref('')
const showPassword = ref(false)

function openForm(u?: User) {
  editing.value = u ?? null
  Object.assign(
    form,
    u
      ? { ...u, password: '', confirm: '', permissions: userPerms(u) }
      : { name: '', username: '', password: '', confirm: '', permissions: [], active: true, treasury: 0 },
  )
  error.value = ''
  showPassword.value = false
  open.value = true
}

/** 10 easy-to-read characters, shown in plain text so the admin can hand it over. */
function generatePassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  form.password = form.confirm = Array.from(bytes, (b) => chars[b % chars.length]).join('')
  showPassword.value = true
}

/* shown once after creating a user, so the credentials can be shared */
const created = ref<{ name: string; username: string; password: string } | null>(null)
const copied = ref(false)
async function copyCredentials() {
  if (!created.value) return
  await copyText(`${t('auth.username')}: ${created.value.username}\n${t('auth.password')}: ${created.value.password}`)
  copied.value = true
}

async function save() {
  const username = form.username.trim()
  if (users.items.value.some((u) => u.id !== editing.value?.id && u.username.toLowerCase() === username.toLowerCase()))
    return (error.value = 'settings.usernameTaken')
  if (form.password && form.password !== form.confirm) return (error.value = 'settings.passwordMismatch')
  if (editing.value?.id === me.value?.id && !form.active) return (error.value = 'users.cannotDisableSelf')
  if (editing.value?.id === me.value?.id && !form.permissions.includes('users_manage')) return (error.value = 'roles.keepOwnAccess')
  const data = { name: form.name.trim(), username, roleId: editing.value?.roleId ?? '', permissions: [...form.permissions], active: form.active, treasury: +form.treasury || 0 }
  if (editing.value) {
    if (!(await users.update(editing.value.id, form.password ? { ...data, password: form.password } : data))) return
  } else {
    if (!(await users.create({ ...data, password: form.password }))) return
    copied.value = false
    created.value = { name: data.name, username, password: form.password }
  }
  open.value = false
}

/* view */
const viewing = ref<User | null>(null)
const viewOpen = ref(false)
function view(u: User) {
  viewing.value = u
  viewOpen.value = true
}

function remove(u: User) {
  if (u.id === me.value?.id) return alert(t('users.cannotDeleteSelf'))
  if (confirm(t('common.confirmDelete', { name: u.name }))) users.remove(u.id)
}

/*
 * Drawer movements between me and the cashier I'm viewing:
 * receive = their drawer to mine, transfer = my drawer to theirs.
 */
type MoveType = 'receive' | 'transfer'
const moveType = ref<MoveType | null>(null)
const move = reactive({ amount: null as number | null, note: '' })
const moveError = ref('')
const amountInput = ref<HTMLInputElement>()
const balance = computed(() => users.get(viewing.value?.id)?.treasury ?? 0)
const myBalance = computed(() => users.get(me.value?.id)?.treasury ?? 0)
const isSelf = computed(() => viewing.value?.id === me.value?.id)
// The drawer the money comes out of, and therefore the limit.
const sourceBalance = computed(() => (moveType.value === 'transfer' ? myBalance.value : balance.value))
const history = computed(() =>
  treasuryMoves.items.value.filter((m) => m.fromUserId === viewing.value?.id || m.toUserId === viewing.value?.id).slice(0, 8),
)

function startMove(type: MoveType) {
  moveType.value = moveType.value === type ? null : type
  Object.assign(move, { amount: null, note: '' })
  moveError.value = ''
  nextTick(() => amountInput.value?.focus())
}

async function submitMove() {
  if (!viewing.value || !moveType.value) return
  const receiving = moveType.value === 'receive'
  const res = await moveTreasury({
    type: moveType.value,
    fromUserId: receiving ? viewing.value.id : me.value!.id,
    toUserId: receiving ? me.value!.id : viewing.value.id,
    amount: move.amount ?? 0,
    byUserId: me.value!.id,
    note: move.note.trim() || undefined,
  })
  if (res === 'insufficient') return (moveError.value = t('users.moveTooMuch', { n: money(sourceBalance.value) }))
  if (res !== 'ok') return (moveError.value = t('users.moveInvalid'))
  moveType.value = null
}

watch(viewOpen, (v) => !v && (moveType.value = null))

/* Renders a page at a time; ListSentinel loads the next when it scrolls into view. */
const paged = usePaged(list, [q])
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="display">{{ $t('users.title') }}</h1>
        <p>{{ $t('users.subtitle') }}</p>
      </div>
      <div class="toolbar">
        <button class="btn" @click="openForm()"><AppIcon name="lucide:plus" :size="16" />{{ $t('users.new') }}</button>
      </div>
    </div>

    <div class="toolbar">
      <input v-model="q" class="input" :placeholder="$t('common.search')" />
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>{{ $t('common.name') }}</th>
            <th>{{ $t('auth.username') }}</th>
            <th>{{ $t('roles.permissions') }}</th>
            <th>{{ $t('users.treasury') }}</th>
            <th>{{ $t('common.status') }}</th>
            <th />
          </tr>
        </thead>
        <tbody v-reveal.stagger>
          <tr v-for="u in paged.rows.value" :key="u.id">
            <td><strong>{{ u.name }}</strong> <span v-if="u.id === me?.id" class="badge blue">{{ $t('users.you') }}</span></td>
            <td class="mono">{{ u.username }}</td>
            <td><span class="badge tabular-nums" :class="userPerms(u).length === ALL_PERMISSIONS.length ? 'green' : 'blue'">{{ userPerms(u).length }}/{{ ALL_PERMISSIONS.length }}</span></td>
            <td class="tabular-nums"><strong>{{ money(u.treasury) }}</strong></td>
            <td><span class="badge" :class="u.active ? 'green' : 'red'">{{ u.active ? $t('users.active') : $t('users.inactive') }}</span></td>
            <td>
              <div class="row-actions">
                <button class="icon-btn" :aria-label="$t('common.view')" @click="view(u)"><AppIcon name="lucide:eye" :size="16" /></button>
                <button class="icon-btn" :aria-label="$t('common.edit')" @click="openForm(u)"><AppIcon name="lucide:pencil" :size="16" /></button>
                <button class="icon-btn danger" :aria-label="$t('common.delete')" @click="remove(u)"><AppIcon name="lucide:trash-2" :size="16" /></button>
              </div>
            </td>
          </tr>
          <tr v-if="!list.length"><td colspan="6" class="empty-row">{{ $t('common.noData') }}</td></tr>
        </tbody>
      </table>
    </div>
    <ListSentinel :paged="paged" />

    <UiModal v-model="open" :title="editing ? $t('users.edit') : $t('users.new')" width="680px">
      <form id="user-form" class="form-grid" @submit.prevent="save">
        <label class="field full"><span>{{ $t('common.name') }}</span><input v-model="form.name" class="input" required /></label>

        <!-- Login credentials -->
        <fieldset class="full m-0 grid grid-cols-1 gap-4 rounded-xl border border-line bg-surface p-4 sm:grid-cols-2">
          <legend class="flex items-center gap-1.5 px-1 text-[13px] font-semibold">
            <AppIcon name="lucide:lock" :size="14" />{{ $t('users.credentials') }}
          </legend>
          <label class="field sm:col-span-2">
            <span>{{ $t('auth.username') }}</span>
            <input
              v-model="form.username"
              class="input mono"
              required
              pattern="[A-Za-z0-9._\-]+"
              autocomplete="off"
              dir="ltr"
              :placeholder="$t('users.usernamePlaceholder')"
            />
            <small>{{ $t('users.usernameHint') }}</small>
          </label>
          <label class="field">
            <span>{{ editing ? $t('settings.newPassword') : $t('users.initialPassword') }}</span>
            <!-- Flex row (no positioning) keeps the reveal button beside the input. -->
            <div class="flex items-center gap-1 rounded-md border border-tool bg-canvas pe-1 transition focus-within:border-accent focus-within:ring-3 focus-within:ring-accent/20">
              <input
                v-model="form.password"
                class="mono min-w-0 flex-1 border-0 bg-transparent px-3 py-2 leading-5 text-ink outline-none"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="new-password"
                :required="!editing"
                minlength="6"
                dir="ltr"
              />
              <button
                type="button"
                class="icon-btn size-7! shrink-0"
                :aria-label="$t('users.showPassword')"
                @click="showPassword = !showPassword"
              >
                <AppIcon :name="showPassword ? 'lucide:lock' : 'lucide:eye'" :size="15" />
              </button>
            </div>
            <small>{{ editing ? $t('users.passwordHint') : $t('users.passwordRule') }}</small>
          </label>
          <label class="field">
            <span>{{ $t('settings.confirmPassword') }}</span>
            <div class="flex items-center gap-1 rounded-md border border-tool bg-canvas pe-1 transition focus-within:border-accent focus-within:ring-3 focus-within:ring-accent/20">
              <input
                v-model="form.confirm"
                class="mono min-w-0 flex-1 border-0 bg-transparent px-3 py-2 leading-5 text-ink outline-none"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="new-password"
                :required="!editing || !!form.password"
                dir="ltr"
              />
              <button
                type="button"
                class="icon-btn size-7! shrink-0"
                :aria-label="$t('users.showPassword')"
                @click="showPassword = !showPassword"
              >
                <AppIcon :name="showPassword ? 'lucide:lock' : 'lucide:eye'" :size="15" />
              </button>
            </div>
          </label>
          <div class="sm:col-span-2">
            <button type="button" class="tool" @click="generatePassword">
              <AppIcon name="lucide:refresh-cw" :size="16" />{{ $t('users.generatePassword') }}
            </button>
          </div>
        </fieldset>

        <label class="field"><span>{{ $t('users.treasury') }}</span><AppNumber v-model="form.treasury" class="input tabular-nums" step="0.01" /></label>
        <label class="check self-end pb-2 sm:pb-2.5"><input v-model="form.active" type="checkbox" /> {{ $t('users.active') }}</label>
        <!-- Permissions -->
        <fieldset class="full m-0 flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
          <legend class="flex items-center gap-1.5 px-1 text-[13px] font-semibold">
            <AppIcon name="lucide:shield" :size="14" />{{ $t('roles.permissions') }}
          </legend>
          <p class="m-0 text-xs text-muted">{{ $t('users.permissionsHint') }}</p>
          <div class="rounded-xl border border-line bg-card p-2">
            <PermissionTree v-model="form.permissions" collapsed-by-default />
          </div>
        </fieldset>
        <div v-if="error" class="error-box full">{{ $t(error) }}</div>
      </form>
      <template #footer="{ close }">
        <button class="tool" type="button" @click="close">{{ $t('common.cancel') }}</button>
        <button class="btn" type="submit" form="user-form">{{ $t('common.save') }}</button>
      </template>
    </UiModal>

    <UiModal :model-value="!!created" :title="$t('users.createdTitle')" width="420px" @update:model-value="(v) => !v && (created = null)">
      <div v-if="created" class="flex flex-col gap-3">
        <p class="m-0 text-muted">{{ $t('users.createdHint', { name: created.name }) }}</p>
        <dl class="paper m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 [&_dd]:m-0 [&_dt]:text-muted">
          <dt>{{ $t('auth.username') }}</dt><dd class="mono">{{ created.username }}</dd>
          <dt>{{ $t('auth.password') }}</dt><dd class="mono">{{ created.password }}</dd>
        </dl>
      </div>
      <template #footer="{ close }">
        <button class="tool" type="button" @click="copyCredentials">
          <AppIcon name="lucide:file-text" :size="16" />{{ copied ? $t('users.copied') : $t('users.copy') }}
        </button>
        <button class="btn" type="button" @click="close">{{ $t('common.close') }}</button>
      </template>
    </UiModal>

    <UiModal v-model="viewOpen" :title="viewing?.name ?? ''" width="520px">
      <dl v-if="viewing" class="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 [&_dd]:m-0 [&_dt]:text-muted">
        <dt>{{ $t('auth.username') }}</dt><dd class="mono">{{ viewing.username }}</dd>
        <dt>{{ $t('common.status') }}</dt><dd>{{ viewing.active ? $t('users.active') : $t('users.inactive') }}</dd>
        <dt>{{ $t('users.salesCount') }}</dt><dd class="tabular-nums">{{ num(salesCount(viewing.id)) }}</dd>
      </dl>
      <!-- Drawer -->
      <section v-if="viewing" class="mt-5 overflow-hidden rounded-xl border border-line">
        <div class="flex flex-wrap items-center justify-between gap-3 bg-paper px-4 py-3.5">
          <div>
            <div class="text-[13px] text-muted">{{ $t('users.treasury') }}</div>
            <div class="stat-value mt-0! text-ink tabular-nums">{{ money(balance) }}</div>
          </div>
          <div v-if="!isSelf" class="flex gap-1.5">
            <button class="tool" :class="{ on: moveType === 'receive' }" :disabled="balance <= 0" @click="startMove('receive')">
              <AppIcon name="lucide:download" :size="15" />{{ $t('users.receive') }}
            </button>
            <button class="tool" :class="{ on: moveType === 'transfer' }" :disabled="myBalance <= 0" @click="startMove('transfer')">
              <AppIcon name="lucide:refresh-cw" :size="15" />{{ $t('users.transfer') }}
            </button>
          </div>
        </div>

        <form v-if="moveType && !isSelf" class="flex flex-col gap-3 border-t border-line px-4 py-4" @submit.prevent="submitMove">
          <p class="m-0 flex items-center gap-2 text-[13px] text-muted">
            <AppIcon name="lucide:wallet" :size="14" />
            {{ moveType === 'receive' ? $t('users.receiveHint', { name: viewing.name }) : $t('users.transferHint', { name: viewing.name }) }}
          </p>
          <label class="field">
            <span>{{ $t('users.amount') }}</span>
            <div class="flex items-center gap-2">
              <AppNumber ref="amountInput" v-model="move.amount" class="input tabular-nums" min="0.01" step="0.01" :max="sourceBalance" required />
              <button type="button" class="tool shrink-0" @click="move.amount = sourceBalance">{{ $t('common.all') }}</button>
            </div>
            <small>{{ moveType === 'transfer' ? $t('users.availableMine', { n: money(sourceBalance) }) : $t('users.available', { n: money(sourceBalance) }) }}</small>
          </label>
          <label class="field"><span>{{ $t('common.notes') }}</span><input v-model="move.note" class="input" /></label>
          <p v-if="moveError" class="error-box m-0">{{ moveError }}</p>
          <div class="flex justify-end gap-2">
            <button type="button" class="tool" @click="moveType = null">{{ $t('common.cancel') }}</button>
            <button class="btn" type="submit">{{ moveType === 'receive' ? $t('users.confirmReceive') : $t('users.confirmTransfer') }}</button>
          </div>
        </form>

        <ul v-if="history.length" class="m-0 list-none divide-y divide-line border-t border-line p-0">
          <li v-for="m in history" :key="m.id" class="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
            <div class="min-w-0">
              <div class="truncate">
                <template v-if="m.type === 'receive'">{{ $t('users.historyReceive', { by: users.get(m.byUserId)?.name ?? '-' }) }}</template>
                <template v-else-if="m.fromUserId === viewing.id">{{ $t('users.historyTransferOut', { to: users.get(m.toUserId)?.name ?? '-' }) }}</template>
                <template v-else>{{ $t('users.historyTransferIn', { from: users.get(m.fromUserId)?.name ?? '-' }) }}</template>
              </div>
              <div class="text-xs text-muted">{{ dateTime(m.date) }}<template v-if="m.note"> · {{ m.note }}</template></div>
            </div>
            <strong class="shrink-0 tabular-nums" :class="m.toUserId === viewing.id ? 'text-success' : 'text-danger'">
              {{ m.toUserId === viewing.id ? '+' : '−' }}{{ money(m.amount) }}
            </strong>
          </li>
        </ul>
      </section>

      <!-- Permissions last, fully folded -->
      <section v-if="viewing" class="mt-5 rounded-xl border border-line p-3">
        <div class="mb-1 flex items-center gap-1.5 px-1 text-[13px] font-semibold">
          <AppIcon name="lucide:shield" :size="14" />{{ $t('roles.permissions') }}
        </div>
        <PermissionTree :model-value="userPerms(users.get(viewing.id) ?? viewing)" readonly collapsed-by-default />
      </section>
    </UiModal>
  </div>
</template>

