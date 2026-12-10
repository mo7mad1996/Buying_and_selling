/**
 * GET /api/trueemit/isvalid - where this install stands, read on every app start.
 * `setup`: secret file present, no business yet (open the activation form).
 * `active` / `expired`: the business and its subscription end.
 * `missing`: no secret file and no business. The install was never activated, so it wipes itself.
 */
export default defineEventHandler(async () => {
  const { state, business } = await licenseState(true)
  if (state === 'missing') wipeInstall('no secret file and no business')
  return { state, business }
})
