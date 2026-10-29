import type { VercelRequest, VercelResponse } from '@vercel/node'
import { withPrisma } from './lib/prisma.js'
import { requireAuth, setCors } from './lib/auth.js'
import { DEFAULT_PRICES } from './lib/prices.js'


export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()

  // GET — public, anyone can read current prices
  if (req.method === 'GET') {
    try {
      const rows = await withPrisma(prisma => prisma.coursePrice.findMany())
      const prices = { ...DEFAULT_PRICES }
      for (const row of rows) {
        prices[row.key] = row.price
      }
      return res.json(prices)
    } catch (err) {
      console.error('GET prices error:', err)
      return res.json(DEFAULT_PRICES) // fallback to defaults on DB error
    }
  }

  // PUT — admin only, bulk update
  if (req.method === 'PUT') {
    return requireAuth(req, res, async () => {
      try {
        const updates = req.body
        if (!updates || typeof updates !== 'object') {
          return res.status(400).json({ error: 'Invalid body', detail: 'Expected JSON object of price keys and values' })
        }
        await withPrisma(async prisma => {
          await Promise.all(
            Object.entries(updates as Record<string, number>).map(([key, price]) =>
              prisma.coursePrice.upsert({
                where:  { key },
                update: { price: Number(price) },
                create: { key, price: Number(price) },
              })
            )
          )
        })
        return res.json({ ok: true })
      } catch (err) {
        console.error('PUT prices error:', err)
        const detail = err instanceof Error ? err.message : String(err)
        return res.status(500).json({ error: 'Failed to save prices', detail })
      }
    })
  }

  return res.status(405).end()
}


