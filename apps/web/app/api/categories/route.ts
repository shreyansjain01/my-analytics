// apps/web/app/api/category-spend/route.ts
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET() {
  try {
    // 1️⃣ Group line items by category and sum the totalAmount
    const categorySpend = await prisma.lineItem.groupBy({
      by: ['category'],
      _sum: { totalAmount: true },
    })

    // 2️⃣ Filter out null categories
    const validCategories = categorySpend.filter((c) => c.category !== null)

    // 3️⃣ Calculate total spend across all categories
    const totalSpend = validCategories.reduce(
      (sum, c) =>
        sum + (parseFloat(c._sum.totalAmount?.toString() || '0') || 0),
      0
    )

    // 4️⃣ Format each category’s spend + percentage of total
    const categories = validCategories.map((cat) => {
      const amount = parseFloat(cat._sum.totalAmount?.toString() || '0') || 0
      const percentage = totalSpend > 0 ? (amount / totalSpend) * 100 : 0

      return {
        category: cat.category || 'Uncategorized',
        totalSpend: parseFloat(amount.toFixed(2)),
        percentage: parseFloat(percentage.toFixed(2)),
      }
    })

    // 5️⃣ Return formatted JSON response
    return NextResponse.json({ categories })
  } catch (error) {
    console.error('Category Spend API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch category spend data' },
      { status: 500 }
    )
  }
}
