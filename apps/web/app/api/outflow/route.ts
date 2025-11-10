// apps/web/app/api/outflow/route.ts
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET() {
  try {
    const today = new Date()

    // 🧾 Get all payment terms that have due dates + linked invoice totals
    const payments = await prisma.paymentTerm.findMany({
      where: { dueDate: { not: null } },
      select: {
        dueDate: true,
        invoice: { select: { invoiceTotal: true } },
      },
    })

    // 🧮 Initialize 4 time-range buckets
    const buckets: Record<string, number> = {
      '0-7 days': 0,
      '8-30 days': 0,
      '31-60 days': 0,
      '60+ days': 0,
    }

    // 🧠 Distribute each payment into its proper bucket
    for (const payment of payments) {
      if (!payment.dueDate) continue
      const diffDays = Math.ceil(
        (payment.dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      )
      const amount = parseFloat(payment.invoice.invoiceTotal?.toString() || '0')

      if (diffDays <= 7) buckets['0-7 days'] += amount
      else if (diffDays <= 30) buckets['8-30 days'] += amount
      else if (diffDays <= 60) buckets['31-60 days'] += amount
      else buckets['60+ days'] += amount
    }

    // 🧾 Convert to array for chart
    const outflow = Object.entries(buckets).map(([range, total]) => ({
      range,
      total: parseFloat(total.toFixed(2)),
    }))

    return NextResponse.json({ outflow })
  } catch (error) {
    console.error('Cash Outflow API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch cash outflow forecast' },
      { status: 500 }
    )
  }
}
