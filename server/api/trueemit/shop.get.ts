/** GET /api/trueemit/shop - the business details (public: the sign-in page shows the name and logo). */
export default defineEventHandler(async () => (await getBusiness()) ?? null)
