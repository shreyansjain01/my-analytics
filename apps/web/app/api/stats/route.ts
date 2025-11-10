// apps/web/app/api/stats/route.ts
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET() {
  try {
    const currentYear = new Date().getFullYear()
    const startOfYear = new Date(`${currentYear}-01-01`)

    // Total spend for the current year
    const totalSpendResult = await prisma.invoice.aggregate({
      where: { invoiceDate: { gte: startOfYear } },
      _sum: { invoiceTotal: true },
    })
    const totalSpend = totalSpendResult._sum.invoiceTotal || 0

    // Total invoices for the current year
    const totalInvoices = await prisma.invoice.count({
      where: { invoiceDate: { gte: startOfYear } },
    })

    // Documents uploaded (processed invoices)
    const documentsUploaded = await prisma.invoice.count({
      where: { status: 'processed' },
    })

    // Average invoice value (across all invoices)
    const avgInvoiceResult = await prisma.invoice.aggregate({
      _avg: { invoiceTotal: true },
    })
    const averageInvoiceValue = avgInvoiceResult._avg.invoiceTotal || 0

    // Return JSON
    return NextResponse.json({
      totalSpend: parseFloat(totalSpend.toString()),
      totalInvoices,
      documentsUploaded,
      averageInvoiceValue: parseFloat(averageInvoiceValue.toString()),
    })
  } catch (error) {
    console.error('Stats API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch stats' },
      { status: 500 }
    )
  }
}
