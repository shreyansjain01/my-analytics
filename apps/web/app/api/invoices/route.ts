// apps/web/app/api/invoices/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(request: NextRequest) {
  try {
    // Extract query parameters
    const searchParams = request.nextUrl.searchParams
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '10')
    const search = searchParams.get('search') || ''
    const sortBy = searchParams.get('sortBy') || 'invoiceDate'
    const sortOrder = searchParams.get('sortOrder') || 'desc'

    // Calculate skip for pagination
    const skip = (page - 1) * limit

    // Build where clause for search
    const where = search
      ? {
          OR: [
            {
              invoiceNumber: {
                contains: search,
                mode: 'insensitive' as const,
              },
            },
            {
              vendor: {
                name: {
                  contains: search,
                  mode: 'insensitive' as const,
                },
              },
            },
          ],
        }
      : {}

    // Determine sort order
    const orderBy = {
      [sortBy]: sortOrder === 'asc' ? 'asc' : 'desc',
    }

    // Fetch invoices with vendor details
    const invoices = await prisma.invoice.findMany({
      where,
      include: {
        vendor: {
          select: { id: true, name: true },
        },
      },
      skip,
      take: limit,
      orderBy,
    })

    // Get total count for pagination
    const total = await prisma.invoice.count({ where })

    // Format response
    const formattedInvoices = invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      vendor: inv.vendor?.name || 'Unknown',
      date: inv.invoiceDate?.toISOString().split('T')[0] || 'N/A',
      amount: parseFloat(inv.invoiceTotal?.toString() || '0'),
      status: inv.status,
    }))

    // Return paginated response
    return NextResponse.json({
      invoices: formattedInvoices,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    })
  } catch (error) {
    console.error('Invoices API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch invoices' },
      { status: 500 }
    )
  }
}
