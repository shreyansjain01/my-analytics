// apps/web/app/api/vendors/top10/route.ts
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET() {
  try {
    // 1️⃣ Group invoices by vendor and sum their total amounts
    const vendorSpend = await prisma.invoice.groupBy({
      by: ['vendorId'],
      _sum: { invoiceTotal: true },
      _count: { id: true },
      orderBy: { _sum: { invoiceTotal: 'desc' } },
      take: 10,
    })

    // 2️⃣ Get total spend (for percentage calculation)
    const totalSpendResult = await prisma.invoice.aggregate({
      _sum: { invoiceTotal: true },
    })

    const totalSpend = parseFloat(
      totalSpendResult._sum.invoiceTotal?.toString() || '0'
    )

    // 3️⃣ Fetch vendor names and format results
    const vendors = await Promise.all(
      vendorSpend.map(async (item) => {
        const vendor = await prisma.vendor.findUnique({
          where: { id: item.vendorId },
          select: { name: true },
        })

        const vendorTotal = parseFloat(
          item._sum.invoiceTotal?.toString() || '0'
        )
        const percentage =
          totalSpend > 0 ? (vendorTotal / totalSpend) * 100 : 0

        return {
          id: item.vendorId,
          name: vendor?.name || 'Unknown',
          totalSpend: vendorTotal,
          invoiceCount: item._count.id,
          percentage: parseFloat(percentage.toFixed(2)),
        }
      })
    )

    // 4️⃣ Return final response
    return NextResponse.json({ vendors })
  } catch (error) {
    console.error('Top 10 vendors API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch top vendors' },
      { status: 500 }
    )
  }
}
