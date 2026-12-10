/**
 * GET /api/trueemit/isvalid - where this install stands, read on every app start.
 * `setup`: the initial organization (from the secret file) waits for activation.
 * `active` / `expired`: the organization and its subscription end.
 * `missing`: no organization (normally caught at startup): the server stops and removes the project.
 */
export default defineEventHandler(async () => {
  const { state, business } = await licenseState(true)
  if (state === 'missing') terminate('no organization')
  return { state, business }
})
