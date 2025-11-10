// apps/web/app/api/trends/route.ts
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET() {
  try {
    // 1️⃣ Fetch all invoices with valid dates
    const invoices = await prisma.invoice.findMany({
      where: { invoiceDate: { not: null } },
      select: {
        invoiceDate: true,
        invoiceTotal: true,
      },
      orderBy: { invoiceDate: 'asc' },
    })

    // 2️⃣ Group by month (YYYY-MM)
    const trendMap = new Map<string, { count: number; total: number }>()

    invoices.forEach((inv) => {
      if (!inv.invoiceDate) return
      const monthKey = inv.invoiceDate.toISOString().slice(0, 7) // e.g. 2025-03
      const current = trendMap.get(monthKey) || { count: 0, total: 0 }

      trendMap.set(monthKey, {
        count: current.count + 1,
        total:
          current.total +
          (parseFloat(inv.invoiceTotal?.toString() || '0') || 0),
      })
    })

    // 3️⃣ Convert to array & format for chart
    const trends = Array.from(trendMap.entries())
      .map(([month, data]) => ({
        month, // YYYY-MM
        invoiceCount: data.count,
        totalSpend: parseFloat(data.total.toFixed(2)),
      }))
      .sort((a, b) => a.month.localeCompare(b.month))

    // 4️⃣ Return response
    return NextResponse.json({ trends })
  } catch (error) {
    console.error('Trends API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch trends' },
      { status: 500 }
    )
  }
}
